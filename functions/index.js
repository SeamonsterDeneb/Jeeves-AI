const functions = require('firebase-functions');
const admin = require('firebase-admin');
const textToSpeech = require('@google-cloud/text-to-speech');

admin.initializeApp();
const client = new textToSpeech.TextToSpeechClient();

function formatTextForTTS(input) {
  if (!input) return '';
  return input
    // 1. Remove code blocks
    .replace(/```[\s\S]*?```/g, '')
    // 2. Remove images ![alt](url) -> alt text
    .replace(/!\[([^\]]*)\]\([^\)]+\)/g, '$1')
    // 3. Convert <a> tags with class "btn" or "action-link-btn" to "button"
    .replace(/<a\b[^>]*class=["'][^"']*\b(?:btn|action-link-btn)\b[^"']*["'][^>]*>(.*?)<\/a>/gi, '$1, button. ')
    // 4. Convert standard HTML links
    .replace(/<a\b[^>]*>(.*?)<\/a>/gi, '$1, link. ')
    // 5. Convert HTML buttons
    .replace(/<button\b[^>]*>(.*?)<\/button>/gi, '$1, button. ')
    // 6. Convert Markdown links
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1, link. ')
    // 7. Remove standalone URLs
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '')
    // 8. Strip heading hashes (# Heading) and pad with periods for pauses before and after
    .replace(/^#{1,6}\s+(.*)$/gm, '. $1. ')
    // 9. Remove bullet point markers (* item, - item)
    .replace(/^\s*[\*\-]\s+/gm, '')
    // 10. Strip bold/italics (*text*, **text**, _text_)
    .replace(/[\*_]{1,2}(.*?)([\*_]{1,2})/g, '$1')
    // 11. Strip inline backticks (`code`)
    .replace(/`([^`]+)`/g, '$1')
    // 12. Strip horizontal rules (---, ***)
    .replace(/^[*\-_]{3,}$/gm, '. ')
    // 13. Clean up multiple spaces and duplicate periods
    .replace(/\s+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

exports.synthesizeSpeech = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const { text, pitch, rate, persona } = req.body;
  let userId;
  try {
    const idToken = (req.get('Authorization') || '').replace('Bearer ', '');
    userId = (await admin.auth().verifyIdToken(idToken)).uid;
  } catch (e) {
    return res.status(401).send('Please sign in');
  }

  const userRef = admin.firestore().collection('users').doc(userId).collection('usage').doc('tts');
  const doc = await userRef.get();
  const now = new Date();
  const thisMonth = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`;
  const saved = doc.data();
  const data = saved && saved.month === thisMonth ? saved : { count: 0, month: thisMonth };

  if (data.count >= 1000000) return res.status(429).send('Quota exceeded');

  const isRegina = persona === 'regina';
  const voiceName = isRegina ? 'en-GB-Standard-A' : 'en-GB-Standard-B';
  const BASE_PITCH = isRegina ? -4 : -4;
  const BASE_RATE = 0.92;
  const pitchOffset = typeof pitch === 'number' && isFinite(pitch) ? pitch : 0;
  const rateMultiplier = typeof rate === 'number' && isFinite(rate) && rate > 0 ? rate : 1.0;
  const finalPitch = Math.max(-20, Math.min(20, BASE_PITCH + pitchOffset));
  const finalRate = Math.max(0.25, Math.min(4.0, BASE_RATE * rateMultiplier));

  const request = {
    input: { text: formatTextForTTS(text) },
    voice: { languageCode: 'en-GB', name: voiceName },
    audioConfig: { audioEncoding: 'MP3', pitch: finalPitch, speakingRate: finalRate },
  };


  const [response] = await client.synthesizeSpeech(request);
  
  // Update quota
  await userRef.set({ 
    count: data.count + text.length, 
    month: thisMonth
  }, { merge: true });

  res.set('Content-Type', 'audio/mpeg');
  res.send(response.audioContent);
});
