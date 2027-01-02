(function(){

  console.log("Jeeves: Initializing... Timestamp:", Date.now());
  if (/[?&]debug\b/.test(location.search)) {
    window.onerror = function(msg, url, line) {
      alert("Jeeves Error: " + msg + " at " + line);
    };
  }

  'use strict';
  // ---------- Firebase Configuration & Initialization ----------
  const firebaseConfig = {
    apiKey: "AIzaSyDKwI4lR1kiaXnjk-hV2ZAUUWy5yvpYzvY",
    authDomain: "jeeves-login-6391e.firebaseapp.com",
    projectId: "jeeves-login-6391e",
    storageBucket: "jeeves-login-6391e.firebasestorage.app",
    messagingSenderId: "273426110474",
    appId: "1:273426110474:web:71f7e27fdd282fc14027f3"
  };

  if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
    window.auth = firebase.auth();
    window.db = firebase.firestore();
    window.db.settings({
      experimentalForceLongPolling: true,
      experimentalAutoDetectLongPolling: false,
      merge: true
    });
  }

  // Configure highlight.js immediately

  hljs.configure({ ignoreUnescapedHTML: true });

  // ---------- Config / storage ----------

  const LS_KEY_API = 'jeeves_api_keys';
  const LS_KEY_PERSONA = 'jeeves_persona';
  const LS_KEY_HONORIFIC = 'jeeves_honorific';
  const LS_KEY_THEME = 'jeeves_theme';
  const LS_KEY_MODEL = 'jeeves_model';
  const LS_KEY_MODEL_OVERRIDES = 'jeeves_model_overrides'; // { [convoType]: modelName }


  const LS_KEY_VOICE_PROFILES = 'jeeves_voice_profiles';
  const LS_KEY_READER_PROGRESS = 'jeeves_reader_progress';
  const LS_KEY_HISTORY = 'jeeves_history';
  const LS_KEY_BLACKLIST = 'jeeves_unavailable_models';
  const LS_KEY_PRICING = 'jeeves_pricing'; // { [modelName]: { inputPerM, outputPerM, free } }
  const LS_KEY_USAGE = 'jeeves_usage_log';
  const LS_KEY_TTS_QUOTA = 'jeeves_tts_quota';
  const LS_KEY_CUSTOM_STORIES = 'jeeves_custom_stories';
  const LS_KEY_STORY_OVERRIDES = 'jeeves_story_overrides'; // { [builtInStoryId]: editedRawLitText }
  const LS_KEY_STORY_CHARACTERS = 'jeeves_story_characters'; // { [storyId]: ['Bertie','Jeeves',...] }
  const LS_KEY_LIBRARY_ORDER = 'jeeves_library_order'; // personal, device-only card order
  const LS_KEY_BOOK_NOTES = 'jeeves_book_notes';
  const LS_KEY_RECIPES = 'jeeves_recipes';
  const LS_KEY_DELETED_HARVESTS = 'jeeves_deleted_harvest_ids';
  const LS_KEY_CONVERSATIONS = 'jeeves_archives';

  const LS_KEY_ACTIVE = 'jeeves_active_id';
  const MAX_TURNS_SENT = 24; // messages (not pairs) sent as context to the API

  function updateUsageDashboard() {
    const now = Date.now();
    const oneMinAgo = now - 60000;
    const recentTokens = state.usageLog.filter(e => e.timestamp > oneMinAgo).reduce((sum, e) => sum + e.input + e.output, 0);
    const dailyRequests = state.usageLog.filter(e => (now - e.timestamp) < 86400000).length;
    const tokenPercent = (recentTokens / 1000000) * 100;
    const reqPercent = (dailyRequests / 1500) * 100;
    const dash = document.getElementById('usage-dashboard');
    if (!dash) return;
    dash.textContent = `Usage: ${Math.round(tokenPercent)}% of token limit | ${Math.round(reqPercent)}% of daily limit`;
    dash.style.background = (tokenPercent > 80 || reqPercent > 80) ? 'rgba(138,59,70,0.4)' : 'transparent';
  }
  // Migration helper
  function getMigratedApiKeys() {
    const legacyKey = localStorage.getItem('jeeves_api_key');
    const stored = localStorage.getItem(LS_KEY_API);
    if (stored) {
      try { return JSON.parse(stored); } catch(e) { return []; }
    }
    if (legacyKey) {
      const migrated = [{ name: 'Default', key: legacyKey }];
      localStorage.setItem(LS_KEY_API, JSON.stringify(migrated));
      localStorage.removeItem('jeeves_api_key');
      return migrated;
    }
    return [];
  }
  let fetchDebounce;
  let state = {
    apiKeys: getMigratedApiKeys(),
    persona: localStorage.getItem(LS_KEY_PERSONA) || 'reggie',
    honorific: localStorage.getItem(LS_KEY_HONORIFIC) || 'Sir',
    theme: localStorage.getItem(LS_KEY_THEME) || 'light',
    model: localStorage.getItem(LS_KEY_MODEL) || '',
    modelOverrides: JSON.parse(localStorage.getItem(LS_KEY_MODEL_OVERRIDES) || '{}'),
    convoType: 'general',
    voiceProfiles: JSON.parse(localStorage.getItem(LS_KEY_VOICE_PROFILES) || '{"Jeeves":{"pitch":0,"rate":1.0,"browserPitch":1.0},"Bertie":{"pitch":2.0,"rate":1.0,"browserPitch":1.1},"Aunt Agatha":{"pitch":5.0,"rate":0.95,"browserPitch":1.35},"Bingo":{"pitch":1.5,"rate":1.05,"browserPitch":1.15},"Aline":{"pitch":4.0,"rate":1.0,"browserPitch":1.25},"Sidney":{"pitch":-2.0,"rate":0.95,"browserPitch":0.85}}'),
    readerProgress: JSON.parse(localStorage.getItem(LS_KEY_READER_PROGRESS) || '{}'),
    readerChapters: JSON.parse(localStorage.getItem('jeeves_reader_chapters') || '{}'),
    history: [],
    conversations: [],
    activeId: localStorage.getItem(LS_KEY_ACTIVE) || 'default',
    fetchedModels: [],
    blacklist: [],
    pricing: {},
    usageLog: JSON.parse(localStorage.getItem(LS_KEY_USAGE)) || [],
    ttsQuota: JSON.parse(localStorage.getItem(LS_KEY_TTS_QUOTA)) || { count: 0, month: '' },
    ttsRate: parseFloat(localStorage.getItem('jeeves_tts_rate')) || 1.0,
    customStories: JSON.parse(localStorage.getItem(LS_KEY_CUSTOM_STORIES) || '[]'),
    storyOverrides: JSON.parse(localStorage.getItem(LS_KEY_STORY_OVERRIDES) || '{}'),
    storyCharacters: JSON.parse(localStorage.getItem(LS_KEY_STORY_CHARACTERS) || '{}'),
    libraryOrder: JSON.parse(localStorage.getItem(LS_KEY_LIBRARY_ORDER) || '[]'),
    bookNotes: JSON.parse(localStorage.getItem(LS_KEY_BOOK_NOTES) || '[]'),
    recipes: JSON.parse(localStorage.getItem(LS_KEY_RECIPES) || '[]'),
    deletedHarvestIds: JSON.parse(localStorage.getItem(LS_KEY_DELETED_HARVESTS) || '[]'),
    activeKeyIndex: parseInt(localStorage.getItem('jeeves_active_key_index')) || 0,
    storyCatalogue: [],
    storyTextCache: new Map(),
    // Always reflects the active key in apiKeys, so every state.apiKey read stays valid
    get apiKey() {
      const entry = this.apiKeys[this.activeKeyIndex] || this.apiKeys[0];
      return ((entry && entry.key) || '').trim();
    },
    set apiKey(v) { /* read-only; edit state.apiKeys instead */ },
  };
  
  state.apiKey = (state.apiKeys[state.activeKeyIndex] || state.apiKeys[0] || {}).key || '';

  // Migrate legacy string-based overrides to object-based overrides
  Object.keys(state.modelOverrides).forEach(mode => {
    if (typeof state.modelOverrides[mode] === 'string') {
      state.modelOverrides[mode] = { keyIndex: 0, model: state.modelOverrides[mode] };
    }
  });

  // Generate a deterministic ID for a harvested snippet
  function makeHarvestId(text) {
    let hash = 0;
    const clean = text.trim();
    for (let i = 0; i < clean.length; i++) {
      hash = ((hash << 5) - hash) + clean.charCodeAt(i);
      hash |= 0;
    }
    return 'h_' + Math.abs(hash).toString(36);
  }

  function getPreferredVoice() {
    const voices = speechSynthesis.getVoices();
    // Allow the user to save a preferred voice name in localStorage
    const savedVoice = localStorage.getItem('jeeves_preferred_voice');
    return voices.find(v => v.name === savedVoice) || voices[0];
  }

  function populateVoiceList() {
    const select = document.getElementById('voice-select');
    if (!select) return;
    const voices = speechSynthesis.getVoices();
    select.innerHTML = voices.map(v => 
      `<option value="${escapeHtml(v.name)}" ${v.name === localStorage.getItem('jeeves_preferred_voice') ? 'selected' : ''}>
        ${escapeHtml(v.name)} (${v.lang})
      </option>`
    ).join('');
  }

  function harvestNotesAndRecipes() {
    const bookMap = new Map();
    state.bookNotes.forEach(n => bookMap.set(n.id, n));

    const recipeMap = new Map();
    state.recipes.forEach(r => recipeMap.set(r.id, r));
    const changed = new Set();

    // Combine saved conversations with the currently active conversation history
    const allConvos = [...(state.conversations || [])];
    if (state.history && state.history.length > 0) {
      allConvos.push({
        id: state.currentConvoId || 'active_session',
        title: state.currentConvoTitle || 'Current Conversation',
        history: state.history,
        updatedAt: Date.now()
      });
    }

    allConvos.forEach(convo => {
      (convo.history || []).forEach(turn => {
        if (!turn) return;
        const role = turn.role || '';
        if (role !== 'model' && role !== 'assistant') return;

        // Extract raw text across all possible turn payload schemas
        let texts = [];
        if (Array.isArray(turn.parts)) {
          turn.parts.forEach(p => { if (p && p.text) texts.push(p.text); });
        }
        if (typeof turn.content === 'string') texts.push(turn.content);
        if (typeof turn.text === 'string') texts.push(turn.text);

        texts.forEach(raw => {
          if (!raw) return;

          // Excluded programming language tags
          const codeLangs = new Set(['javascript','js','json','html','css','scss','typescript','ts','python','py','bash','sh','shell','sql','xml','yaml','yml','php','c','cpp','cs','java','go','rust']);

          // Scan all fenced blocks: ```lang ... ```
          const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/gi;
          let match;
          while ((match = fenceRegex.exec(raw)) !== null) {
            const [ , rawLang = '', rawBody = '' ] = match;
            const lang = rawLang.trim().toLowerCase();
            const body = rawBody.trim();
            if (!body || body.length < 15) continue;

            const id = makeHarvestId(body);
            if (state.deletedHarvestIds.includes(id)) continue;

            // 1. Distinguish culinary recipes
            const hasIngredients = /\b(ingredients|yield|servings|prep time|cook time)\b/i.test(body);
            const hasCulinaryUnits = /\b(tablespoons?|tbsp|teaspoons?|tsp|cups?|ounces?|oz|grams?|cloves?|pinch)\b/i.test(body);
            const hasCulinarySteps = /\b(whisk|bake|saute|sauté|simmer|boil|stir|preheat|garnish|blend|fold in)\b/i.test(body);

            if ((hasIngredients && hasCulinaryUnits) || (hasIngredients && hasCulinarySteps)) {
              if (!recipeMap.has(id)) {
                const recipeTitle = deriveRecipeTitle(body, raw);
                const blockTime = turn.timestamp || convo.updatedAt || 0;
                const sibling = recipeTitle === 'Culinary Creation' ? null : [...recipeMap.values()].find(r => (r.title || '').trim().toLowerCase() === recipeTitle.trim().toLowerCase());
                if (sibling) {
                  if (blockTime > (sibling.timestamp || 0) && sibling.text !== body) {
                    Object.assign(sibling, { text: body, timestamp: blockTime, convoId: convo.id, convoTitle: convo.title || 'Conversation' });
                    changed.add(sibling.id);
                  }
                  continue;
                }
                changed.add(id);
                recipeMap.set(id, {
                  id,
                  convoId: convo.id,
                  convoTitle: convo.title || 'Conversation',
                  title: recipeTitle,
                  text: body,
                  category: categorizeRecipeText(recipeTitle, body),
                  timestamp: turn.timestamp || convo.updatedAt || Date.now()
                });
              }
              continue; // Do not also add recipes into the Book of Jeeves
            }

            // 2. Identify Book of Jeeves prose notes & poetry (non-programming blocks)
            const isExplicitProse = /^(copy|draft|quote|prose|poem|poetry|text|note|markdown|md)?$/i.test(lang);
            const isScriptDialogue = /^\[(?:Jeeves|Bertie|Aunt\s+[A-Za-z]+|Bingo|Gussie)\]/im.test(body);
            const isCodeHeuristic = /^(?:import |export |const |let |var |function |class |def |public |private |<div|<script)/m.test(body);

            if (isExplicitProse && !codeLangs.has(lang) && !isScriptDialogue && !isCodeHeuristic) {
              // Avoid capturing raw JSON / story payload markers
              if (body.startsWith('[[READ_STORY') || (body.startsWith('{') && body.endsWith('}'))) continue;


              if (!bookMap.has(id)) {
                const [rawFirstLine = ''] = body.split('\n');
                const firstLine = rawFirstLine.replace(/^[#*-\s]+/, '').trim();
                const noteTitle = firstLine.length > 40 ? firstLine.substring(0, 37) + '…' : (firstLine || 'Distilled Note');
                bookMap.set(id, {
                  id,
                  convoId: convo.id,
                  convoTitle: convo.title || 'Conversation',
                  title: noteTitle,
                  text: body,
                  timestamp: turn.timestamp || convo.updatedAt || Date.now()
                });
              }
            }
          }
        });
      });
    });

    state.bookNotes = Array.from(bookMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    state.recipes = Array.from(recipeMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    try {
      localStorage.setItem(LS_KEY_BOOK_NOTES, JSON.stringify(state.bookNotes));
      localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes));
    } catch(e){}
    changed.forEach(id => pushRecipeToCloud(state.recipes.find(r => r.id === id)));
  }

    // Falls back to the default model whenever a mode has no override set.
  function getModelForConvoType(type){
    const override = state.modelOverrides && state.modelOverrides[type];
    if (override && typeof override === 'object') return override.model || state.model;
    return override || state.model;
  }
  function getKeyForConvoType(type){
    const override = state.modelOverrides[type];
    const entry = (override && override.model) ? state.apiKeys[override.keyIndex] : null;
    return (entry && entry.key) ? entry.key.trim() : state.apiKey;
  }
  let isAuthenticated = false;
  let cloudSyncTimer = null;
  let currentUser = null;

    async function signInWithGoogle() {
    if (!window.auth) return;
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await window.auth.signInWithPopup(provider);
    } catch (err) {
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') {
        window.auth.signInWithRedirect(provider);   // last resort
      } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
        console.error('Sign-in error:', err);
        alert(`Authentication error (${err.code}): ${err.message}`);
      }
    }
  }


  function signOutUser() {
    if (!window.auth) return;
    window.auth.signOut();
  }

  if (typeof firebase !== 'undefined') {
    window.auth.onAuthStateChanged(async (user) => {
      currentUser = user;
      isAuthenticated = !!user;
      const authBtn = document.getElementById('auth-btn');
      const authStatus = document.getElementById('auth-user-status');
      if (authBtn) {
        authBtn.textContent = user ? 'Sign Out' : 'Sign In with Google';
      }
      if (authStatus) {
        authStatus.textContent = user ? `Logged in as ${user.email}` : '';
      }

      listenForSuggestions();

      if (user) {

          await Promise.all([
            pullUserSettings(),
            pullCloudArchives(),
            pullCloudStories(),
            pullVoiceProfiles(),
            pullCloudRecipes()
          ]);
          harvestNotesAndRecipes();
          if (state.apiKey && chatEl && chatEl.querySelector('.empty-state')) replayHistory();
          if (archiveOverlay && archiveOverlay.classList.contains('open')) {
            if (state.activeArchiveTab === 'library') {
              renderLibrary();
            } else if (state.activeArchiveTab === 'book') {
              renderBookOfJeeves();
            } else if (state.activeArchiveTab === 'recipes') {
              renderRecipeBox();
            } else {
              renderArchives();
            }
          }

      }
    });

    window.auth.getRedirectResult().catch(err => {
      console.error(`Authentication difficulty, ${state.honorific}:`, err);
      if (err.code === 'auth/unauthorized-domain') {
        alert(`Authentication failed: This domain is not authorized in the Firebase Console. Please add "${window.location.hostname}" under Firebase -> Authentication -> Settings -> Authorized Domains.`);
      } else if (err.code) {
        alert(`Authentication error (${err.code}): ${err.message}`);
      }
    });
  }

  async function pushUserSettingsToCloud() {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    if (!state.apiKeys.length) return;
    try {
      await window.db.collection('users').doc(window.auth.currentUser.uid).collection('settings').doc('credentials').set({
        apiKeys: state.apiKeys,
        activeKeyIndex: state.activeKeyIndex,
        apiKey: firebase.firestore.FieldValue.delete(),
        updatedAt: Date.now()
      }, { merge: true });
    } catch (err) {
      console.warn(`User settings sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullUserSettings() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const doc = await window.db.collection('users').doc(window.auth.currentUser.uid).collection('settings').doc('credentials').get();
      if (doc.exists) {
        const data = doc.data();
        if (Array.isArray(data.apiKeys) && data.apiKeys.length) {
          state.apiKeys = data.apiKeys;
          if (typeof data.activeKeyIndex === 'number') state.activeKeyIndex = data.activeKeyIndex;
          if (state.activeKeyIndex >= state.apiKeys.length) state.activeKeyIndex = 0;
          localStorage.setItem(LS_KEY_API, JSON.stringify(state.apiKeys));
          localStorage.setItem('jeeves_active_key_index', state.activeKeyIndex);
        } else if (data.apiKey && !state.apiKeys.length) {
          // Legacy single-key document, only used when this device has no keys of its own
          state.apiKeys = [{ name: 'Default', key: data.apiKey }];
          localStorage.setItem(LS_KEY_API, JSON.stringify(state.apiKeys));
          pushUserSettingsToCloud();
        } else if (state.apiKeys.length) {
          pushUserSettingsToCloud();
        }
      } else if (state.apiKeys.length) {
        pushUserSettingsToCloud();
      }
    } catch (err) {
      console.warn(`User settings fetch difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullCloudArchives() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const snapshot = await window.db
        .collection('users')
        .doc(window.auth.currentUser.uid)
        .collection('conversations')
        .get();

      const cloudConvos = [];
      snapshot.forEach(doc => {
        cloudConvos.push({ id: doc.id, ...doc.data() });
      });

      if (cloudConvos.length > 0) {
        const convoMap = new Map();
        (state.conversations || []).forEach(c => convoMap.set(c.id, c));
        cloudConvos.forEach(c => {
          const local = convoMap.get(c.id);
          if (!local || ((c.updatedAt || 0) >= (local.updatedAt || 0) && (c.history || []).length >= (local.history || []).length)) {
            convoMap.set(c.id, c);
          }
        });
        state.conversations = Array.from(convoMap.values());
        state.conversations.forEach(saveConvoToIDB);

        const active = state.conversations.find(c => c.id === state.activeId);
        if (active && active.history) {
          state.history = active.history;
        }
        if (archiveOverlay && archiveOverlay.classList.contains('open')) {
          renderArchives();
        }
      }
    } catch (err) {
      console.warn(`Cloud fetch difficulty, ${state.honorific}:`, err);
    }
  }

  async function pushStoryToCloud(id, title, rawLit, isNew) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const user = window.auth.currentUser;
      const displayName = user.displayName || user.email || 'A family member';
      const payload = {
        title,
        lit: rawLit,
        characters: state.storyCharacters[id] || [],
        updatedAt: Date.now(),
        updatedBy: user.uid,
        updatedByName: displayName
      };
      if (isNew) {
        payload.addedBy = user.uid;
        payload.addedByName = displayName;
        payload.createdAt = Date.now();
      }
      await window.db.collection('stories').doc(id).set(payload, { merge: true });
    } catch (err) {
      console.warn(`Cloud story sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullCloudStories() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      await pullPrivateStories();
      const snapshot = await window.db.collection('stories').get();
      snapshot.forEach(doc => {
        const data = doc.data();
        const id = doc.id;
        if (data.chapters) {
          if (data.characters) state.storyCharacters[id] = data.characters;
          const entry = { id, title: data.title, author: data.author || '', chapters: data.chapters, addedByName: data.addedByName, createdAt: data.createdAt || 0 };
          const at = state.customStories.findIndex(s => s.id === id);
          if (at >= 0) state.customStories[at] = entry; else state.customStories.push(entry);
          return;
        }
        state.storyTextCache.set(id, data.lit);
        if (data.characters) state.storyCharacters[id] = data.characters;
        if ((state.storyCatalogue || []).some(s => s.id === id)) {
          state.storyOverrides[id] = data.lit;
        } else {
          const idx = state.customStories.findIndex(s => s.id === id);
          const entry = { id, title: data.title, rawLit: data.lit, addedByName: data.addedByName, createdAt: data.createdAt || 0 };
          if (idx >= 0) {
            state.customStories[idx] = entry;
          } else {
            state.customStories.push(entry);
          }
        }
      });
      try {
        localStorage.setItem(LS_KEY_STORY_OVERRIDES, JSON.stringify(state.storyOverrides));
        localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories));
        localStorage.setItem(LS_KEY_STORY_CHARACTERS, JSON.stringify(state.storyCharacters));
      } catch(e){}
      if (archiveOverlay && archiveOverlay.classList.contains('open') && state.activeArchiveTab === 'library') {
        renderLibrary();
      }
    } catch (err) {
      console.warn(`Story library sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function pushPrivateStoryToCloud(story, rawLit) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    if (story.chapters) return pushChapteredStoryToCloud(story, []);
    try {
      await window.db.collection('users').doc(window.auth.currentUser.uid).collection('stories').doc(story.id).set({
        title: story.title,
        author: story.author || '',
        lit: rawLit || story.rawLit || '',
        characters: state.storyCharacters[story.id] || [],
        createdAt: story.createdAt || Date.now(),
        updatedAt: Date.now()
      }, { merge: true });
      const entry = state.customStories.find(s => s.id === story.id);
      if (entry) entry.synced = true;
      try { localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories)); } catch(e){}
    } catch (err) {
      console.warn(`Private story sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function deletePrivateStoryFromCloud(id) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      await window.db.collection('users').doc(window.auth.currentUser.uid).collection('stories').doc(id).delete();
    } catch (err) {
      console.warn(`Private story delete difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullPrivateStories() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const snapshot = await window.db.collection('users').doc(window.auth.currentUser.uid).collection('stories').get();
      const inCloud = new Set();
      snapshot.forEach(doc => {
        const d = doc.data();
        inCloud.add(doc.id);
        if (!d.chapters) state.storyTextCache.set(doc.id, d.lit);
        if (d.characters) state.storyCharacters[doc.id] = d.characters;
        const entry = { id: doc.id, title: d.title, author: d.author || '', createdAt: d.createdAt || 0, isPrivate: true, synced: true };
        if (d.chapters) { entry.chapters = d.chapters; entry.cast = d.cast || {}; } else { entry.rawLit = d.lit; }
        const idx = state.customStories.findIndex(s => s.id === doc.id);
        if (idx >= 0) state.customStories[idx] = entry; else state.customStories.push(entry);
      });
      state.customStories = state.customStories.filter(s => !s.isPrivate || inCloud.has(s.id) || !s.synced);
      state.customStories.filter(s => s.isPrivate && !inCloud.has(s.id)).forEach(s => s.chapters ? pushChapteredStoryToCloud(s) : pushPrivateStoryToCloud(s));
      try {
        localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories));
        localStorage.setItem(LS_KEY_STORY_CHARACTERS, JSON.stringify(state.storyCharacters));
      } catch(e){}
    } catch (err) {
      console.warn(`Private story fetch difficulty, ${state.honorific}:`, err);
    }
  }

  async function pushVoiceProfilesToCloud() {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      await window.db.collection('voiceProfiles').doc('shared').set({
        profiles: state.voiceProfiles,
        updatedAt: Date.now(),
        updatedBy: window.auth.currentUser.uid
      }, { merge: true });
    } catch (err) {
      console.warn(`Voice profile sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullVoiceProfiles() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const doc = await window.db.collection('voiceProfiles').doc('shared').get();
      if (doc.exists) {
        const data = doc.data();
        if (data.profiles) {
          state.voiceProfiles = { ...state.voiceProfiles, ...data.profiles };
          try { localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles)); } catch(e){}
        }
      }
    } catch (err) {
      console.warn(`Voice profile fetch difficulty, ${state.honorific}:`, err);
    }
  }

  async function pushRecipeToCloud(recipe) {
    if (!recipe) return;
    recipe.updatedAt = Date.now();
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      await window.db.collection('users').doc(window.auth.currentUser.uid).collection('recipes').doc(recipe.id).set(recipe, { merge: true });
    } catch (err) {
      console.warn(`Recipe sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function deleteRecipeFromCloud(id) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const userDoc = window.db.collection('users').doc(window.auth.currentUser.uid);
      await userDoc.collection('recipes').doc(id).delete();
      await userDoc.collection('settings').doc('recipeBox').set({ deleted: firebase.firestore.FieldValue.arrayUnion(id) }, { merge: true });
    } catch (err) {
      console.warn(`Recipe delete difficulty, ${state.honorific}:`, err);
    }
  }

  async function pullCloudRecipes() {
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return;
    try {
      const userDoc = window.db.collection('users').doc(window.auth.currentUser.uid);
      const tombRef = userDoc.collection('settings').doc('recipeBox');
      const [snapshot, tomb] = await Promise.all([userDoc.collection('recipes').get(), tombRef.get()]);
      const cloudDeleted = (tomb.exists && tomb.data().deleted) || [];
      const localOnly = state.deletedHarvestIds.filter(id => !cloudDeleted.includes(id));
      if (localOnly.length) tombRef.set({ deleted: firebase.firestore.FieldValue.arrayUnion(...localOnly) }, { merge: true });
      state.deletedHarvestIds = Array.from(new Set([...state.deletedHarvestIds, ...cloudDeleted]));
      const merged = new Map(state.recipes.map(r => [r.id, r]));
      const inCloud = new Map();
      snapshot.forEach(doc => {
        const c = { id: doc.id, ...doc.data() };
        inCloud.set(c.id, c);
        const l = merged.get(c.id);
        if (!l || (c.updatedAt || c.timestamp || 0) >= (l.updatedAt || l.timestamp || 0)) merged.set(c.id, c);
      });
      state.deletedHarvestIds.forEach(id => merged.delete(id));
      state.recipes = Array.from(merged.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      try {
        localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes));
        localStorage.setItem(LS_KEY_DELETED_HARVESTS, JSON.stringify(state.deletedHarvestIds));
      } catch(e){}
      state.recipes.filter(r => inCloud.get(r.id) !== r).forEach(r => pushRecipeToCloud(r));
    } catch (err) {
      console.warn(`Recipe fetch difficulty, ${state.honorific}:`, err);
    }
  }

  let pendingAttachments = [];

  const JEEVES_BUILD = 'voice-fix-2026-09-26b'; 


  function applyTheme(themeName) {
    if (themeName === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }
  applyTheme(state.theme);


  try {
    const savedConversations = localStorage.getItem(LS_KEY_CONVERSATIONS);
    if (savedConversations) {
      state.conversations = JSON.parse(savedConversations);
    } else {
      // First time loading conversations: migrate any pre-existing single-conversation
      // history (from before the archive feature existed) into a "Main Conversation".
      let migratedHistory = [];
      try {
        const savedHistory = localStorage.getItem(LS_KEY_HISTORY);
        if (savedHistory) migratedHistory = JSON.parse(savedHistory);
      } catch(e){ /* ignore malformed legacy history */ }
      state.conversations = [{ id: 'default', title: 'Main Conversation', history: migratedHistory, updatedAt: 0 }];
    }
    if (!state.conversations.length) {
      state.conversations = [{ id: 'default', title: 'Main Conversation', history: [], updatedAt: Date.now() }];
    }
  } catch(e){
    state.conversations = [{ id: 'default', title: 'Main Conversation', history: [], updatedAt: Date.now() }];
  }

  {
    const activeConvo = state.conversations.find(c => c.id === state.activeId);
    if (activeConvo) {
      state.history = activeConvo.history || [];
    } else {
      // Not loaded yet, so remember which conversation was chosen
      state.history = [];
    }
  }

  async function generateTitle(history) {
    // Include library catalog in prompt and tool definitions
    const storyTitles = (state.customStories || []).map(s => `"${s.title}" (ID: ${s.id})`).join(', ');
    const systemInstruction = `You are Jeeves. Available stories in library: [${storyTitles}]. If the user asks for a story or accepts a story suggestion, call the read_story tool function with the matching story ID.`;
    const context = history.slice(0, 3).map(turn => turn.parts.map(p => p.text).join(' ')).join(' ').substring(0, 500);
    const url = `https://generativelanguage.googleapis.com/v1beta/${state.model}:generateContent?key=${encodeURIComponent(state.apiKey)}`;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `Summarize the following into a title of 3-5 words: "${context}"` }] }]
        })
      });
      const data = await resp.json();
      return data.candidates[0].content.parts[0].text.replace(/["']/g, '').trim();
    } catch(e) { return 'New Conversation'; }
  }

  function deleteConvoEverywhere(id) {
    chapterStore.remove('convo:' + id);
    if (isAuthenticated && window.db && (window.auth != null ? window.auth.currentUser : undefined)) {
      window.db.collection('users').doc(window.auth.currentUser.uid).collection('conversations').doc(id).delete().catch(console.error);
    }
  }

  async function refineAllTitles() {
    const btn = document.getElementById('refine-titles-btn');
    let statusSpan = document.getElementById('tidy-status-msg');

    if (!document.getElementById('tidy-anim-style')) {
      const style = document.createElement('style');
      style.id = 'tidy-anim-style';
      style.textContent = `
        @keyframes tidyBorderGlow {
          0% { box-shadow: 0 0 0 1px var(--brass-bright, #d4af37); }
          50% { box-shadow: 0 0 10px 3px var(--brass-bright, #d4af37); border-color: var(--brass-bright, #d4af37) !important; }
          100% { box-shadow: 0 0 0 1px var(--brass-bright, #d4af37); }
        }
        .tidying-border {
          animation: tidyBorderGlow 1.4s infinite ease-in-out !important;
          opacity: 0.9;
        }
      `;
      document.head.appendChild(style);
    }

    if (btn) {
      btn.disabled = true;
      btn.classList.add('tidying-border');
      if (!statusSpan) {
        statusSpan = document.createElement('span');
        statusSpan.id = 'tidy-status-msg';
        statusSpan.style.marginLeft = '8px';
        statusSpan.style.fontSize = '12px';
        statusSpan.style.color = 'var(--mist, #888)';
        statusSpan.style.fontFamily = 'var(--font-ui, sans-serif)';
        btn.insertAdjacentElement('afterend', statusSpan);
      }
      statusSpan.textContent = 'Tidying up…';
    }

    try {
      state.conversations.filter(c => c.history.length === 0 && c.id !== 'default' && c.id !== state.activeId).forEach(c => deleteConvoEverywhere(c.id));
      state.conversations = state.conversations.filter(c => c.history.length > 0 || c.id === 'default' || c.id === state.activeId);
      const unnamed = state.conversations.filter(c => (c.title === 'New Conversation' || !c.title) && c.history.length > 0);
      for (const convo of unnamed) {
        convo.title = await generateTitle(convo.history);
        convo.updatedAt = Date.now();
        syncConvoToCloud(convo);
        saveConvoToIDB(convo);
      }
      renderArchives();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('tidying-border');
      }
      if (statusSpan) {
        statusSpan.textContent = '';
      }
    }
  }


  try {
    const savedBlacklist = localStorage.getItem(LS_KEY_BLACKLIST);
    if (savedBlacklist) state.blacklist = JSON.parse(savedBlacklist);
  } catch(e){ state.blacklist = []; }

  try {
    const savedPricing = localStorage.getItem(LS_KEY_PRICING);
    if (savedPricing) state.pricing = JSON.parse(savedPricing);
  } catch(e){ state.pricing = {}; }

  try {
    const savedFetched = localStorage.getItem('jeeves_fetched_models');
    if (savedFetched) state.fetchedModels = JSON.parse(savedFetched);
  } catch(e){ state.fetchedModels = []; }

  function persistBlacklist(){
    localStorage.setItem(LS_KEY_BLACKLIST, JSON.stringify(state.blacklist));
  }
  function getTtsQuota() {
    const saved = localStorage.getItem(LS_KEY_TTS_QUOTA);
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${now.getMonth()}`;
    if (saved) {
      const data = JSON.parse(saved);
      if (data.month === currentMonth) return data.count;
    }
    return 0;
  }
  function shortModelName(fullName){
    return (fullName || '').replace(/^models\//, '');
  }

  // ---------- DOM refs ----------
  const chatEl = document.getElementById('chat');
  const inputEl = document.getElementById('input');
  const sendBtn = document.getElementById('send-btn');
  const settingsBtn = document.getElementById('settings-btn');
  const closeModalBtn = document.getElementById('close-modal');
  const modalOverlay = document.getElementById('modal-overlay');
  const toggleKeyBtn = document.getElementById('toggle-key');
  const honorificInput = document.getElementById('honorific');
  const modelSelect = document.getElementById('model-select');
  const saveSettingsBtn = document.getElementById('save-settings-btn');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const refreshAppBtn = document.getElementById('refresh-app-btn');
  const statusArea = document.getElementById('status-area');
  const verifyModelBtn = document.getElementById('verify-model-btn');
  const hiddenModelsNote = document.getElementById('hidden-models-note');
  const freeTierCheck = document.getElementById('free-tier-check');
  const priceInputEl = document.getElementById('price-input');
  const priceOutputEl = document.getElementById('price-output');
  const pricingInputsWrap = document.getElementById('pricing-inputs');
  const sessionTotalNote = document.getElementById('session-total-note');
  const imgPreviewBar = document.getElementById('img-preview-bar');
  const imgPreviewSrc = document.getElementById('img-preview-src');
  const removeImgBtn = document.getElementById('remove-img-btn');
  const attachBtn = document.getElementById('attach-btn');
  const fileInput = document.getElementById('file-input');
  const micBtn = document.getElementById('mic-btn');
  const muteBtn = document.getElementById('mute-btn');

  const ttsAudio = new Audio();
  let ttsUnlocked = false;
  function unlockAudio() {
    if (ttsUnlocked || !ttsAudio.paused) return;   // never stomp on a clip that is already playing
    ttsAudio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    ttsAudio.play().then(() => { ttsUnlocked = true; }).catch(() => {});
  }
  let isAutoSpeakEnabled = false;

  const TYPED_HINT = 'Enter to send · Shift+Enter for a new line';
  const VOICE_HINTS = [
    'Say &ldquo;if you please, Jeeves&rdquo; when you want him to answer',
    'Say &ldquo;over to you, Jeeves&rdquo; when you\u2019d like him to respond',
    'Say &ldquo;what do you think, Jeeves?&rdquo; when you are finished',
    'Say &ldquo;your thoughts, Jeeves?&rdquo; when you want his reply',
    'Say &ldquo;take it away, Jeeves&rdquo; to hand the floor to him',
    'Say &ldquo;if you would, Jeeves&rdquo; when you are ready for him to speak',
    'Say &ldquo;thank you, Jeeves&rdquo; when you are ready for his wisdom'
  ];
  let voiceHintInterval = null;
  let voiceHintIndex = 0;

  function updateComposerHint() {
    const hintEl = document.getElementById('composer-hint');
    if (!hintEl) return;
    if (voiceHintInterval) {
      clearInterval(voiceHintInterval);
      voiceHintInterval = null;
    }
    const isMicActive = (typeof isRecognitionActive !== 'undefined' && isRecognitionActive) || (micBtn && micBtn.classList.contains('listening'));
    if (isMicActive) {
      hintEl.innerHTML = VOICE_HINTS[voiceHintIndex % VOICE_HINTS.length];
      voiceHintInterval = setInterval(() => {
        voiceHintIndex = (voiceHintIndex + 1) % VOICE_HINTS.length;
        const stillListening = (typeof isRecognitionActive !== 'undefined' && isRecognitionActive) || (micBtn && micBtn.classList.contains('listening'));
        if (hintEl && stillListening) {
          hintEl.style.opacity = '0';
          setTimeout(() => {
            hintEl.innerHTML = VOICE_HINTS[voiceHintIndex];
            hintEl.style.opacity = '1';
          }, 200);
        }
      }, 10000);
    } else {
      voiceHintIndex = 0;
      hintEl.style.opacity = '1';
      hintEl.innerHTML = TYPED_HINT;
    }
  }

  document.getElementById('toggle-tts-btn').addEventListener('click', () => {
    const activePage = ((found) => found != null ? found.innerText : undefined)(document.querySelector('.page-content')) || "";
    toggleTTS(activePage);
  });

  function toggleAutoSpeak(forcedState, shouldReadLatest = false) {
    isAutoSpeakEnabled = (typeof forcedState === 'boolean') ? forcedState : !isAutoSpeakEnabled;
    updateComposerHint();

    if (muteBtn) {
      muteBtn.classList.toggle('active', isAutoSpeakEnabled);
      muteBtn.setAttribute('data-tooltip', isAutoSpeakEnabled ? 'Voice output: On' : 'Voice output: Off');
      muteBtn.title = isAutoSpeakEnabled ? 'Voice output: On' : 'Voice output: Off';
    }

    if (!isAutoSpeakEnabled) {
      stopSpeech();   // clears the queue and resets the speaking state, not just the current sentence
    } else if (shouldReadLatest) {
      // Read the most recent model response only when explicitly requested
      const lastModelTurn = [...state.history].reverse().find(t => t.role === 'model');
      if (lastModelTurn) {
        const textPart = (lastModelTurn.parts || []).find(p => p.text);
        if (textPart && textPart.text) {
          speak(textPart.text);
        }
      }
    }
  }

  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      const turningOff = isAutoSpeakEnabled;
      toggleAutoSpeak(undefined, !isAutoSpeakEnabled);
      if (turningOff && attendantMode) endAttendant(false);   // attendant mode is a spoken mode: voice off ends it
    });
  }


  
  function clearPendingImages(){
    pendingAttachments = [];
    if (imgPreviewBar) {
      imgPreviewBar.innerHTML = '';
      imgPreviewBar.classList.remove('show');
    }
    if (fileInput) fileInput.value = '';
  }
  
  function handleFile(file){
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const id = Date.now();
      const attachment = file.type.startsWith('image/') 
      ? { id, type: 'image', mimeType: file.type, base64Data: e.target.result.split(',')[1], dataUrl: e.target.result }
      : { id, type: 'text', fileName: file.name, textContent: e.target.result };
      pendingAttachments.push(attachment);
      const thumb = document.createElement('div');
      thumb.className = 'img-thumb-wrap';
      thumb.innerHTML = (attachment.type === 'image' ? `<img src="${attachment.dataUrl}" style="height:60px;border-radius:6px;border:1px solid var(--hairline);">` : `<span style="font-size:12px;padding:6px;background:var(--ink-panel-2);border:1px solid var(--hairline);border-radius:6px;">📄 ${attachment.fileName}</span>`) + `<button type="button" class="img-thumb-remove">&times;</button>`;
      thumb.querySelector('button').onclick = () => { pendingAttachments = pendingAttachments.filter(a => a.id !== id); thumb.remove(); if (!pendingAttachments.length && imgPreviewBar) imgPreviewBar.classList.remove('show'); };
      if (imgPreviewBar) {
        imgPreviewBar.appendChild(thumb);
        imgPreviewBar.classList.add('show');
      }

    };
    file.type.startsWith('image/') ? reader.readAsDataURL(file) : reader.readAsText(file);
  }
  
  
  
  // Paste handler
  document.addEventListener('paste', (e) => {
    const clipboardData = e.clipboardData || (e.originalEvent && e.originalEvent.clipboardData);
    if (!clipboardData || !clipboardData.items) return;
    for (const item of clipboardData.items) {
      if (item.kind === 'file') {
        e.preventDefault();
        const file = item.getAsFile();
        handleFile(file);
        break;
      }
    }
  });
  
  // Drag and drop handler
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  });
  
  // Attachment button handlers
  if (attachBtn && fileInput) {
    attachBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      if (e.target.files) {
        for(let i = 0; i < e.target.files.length; i++) {
          handleFile(e.target.files[i]);
        }
      }
    });
  }

  
  if (removeImgBtn) removeImgBtn.addEventListener('click', clearPendingImages);
  
  // ---------- Markdown rendering ----------
  if (typeof marked !== 'undefined') {
    marked.setOptions({ breaks: true, gfm: true });
  }
  
  
  function escapeHtml(str){
    return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function addNewTabAffordance(anchor){
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    const icon = document.createElement('span');
    icon.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:baseline;margin-left:4px;"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg>';
    anchor.appendChild(icon.firstChild);
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = '(opens in a new tab)';
    anchor.appendChild(sr);
  }

  
  function handleFootnoteClick(e) {
    const link = e.target.closest('a.footnote-ref, a[href^="#ref-"]');
    if (!link) return;
    e.preventDefault();
    const refId = (link.getAttribute('href') || '').replace(/^#/, '');
    const refEl = document.getElementById(refId);
    if (refEl) {
      refEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      refEl.style.transition = 'background-color 0.4s ease';
      const origBg = refEl.style.backgroundColor;
      refEl.style.backgroundColor = 'var(--ink-panel-2, rgba(212, 175, 55, 0.2))';
      setTimeout(() => { refEl.style.backgroundColor = origBg; }, 1500);
    }
  }

  let footnoteScopeCounter = 0;
  function getFootnoteScope(container){
    if (!container.dataset.footnoteScope) {
      container.dataset.footnoteScope = 'm' + (++footnoteScopeCounter);
    }
    return container.dataset.footnoteScope;
  }
  function renderMarkdownInto(container, rawText){
    const scope = getFootnoteScope(container);
    let text = rawText || '';
    const jeevesCodeBlocks = [];

    // Shield fenced/inline code so citation & LaTeX cleanup can't touch it
      text = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, (m) => {
        jeevesCodeBlocks.push(m);
        return `\u0000JCB${jeevesCodeBlocks.length - 1}\u0000`;
      });

      // Convert basic inline LaTeX like $\text{Na}^+$ or $\text{Cl}^-$ to standard text
      text = text.replace(/\$\\text\{([A-Za-z0-9]+)\}\^\{?([+-]|\d+)\}?\$/g, '$1<sup>$2</sup>');
      text = text.replace(/\$([^$]+)\$/g, '$1');

      // Normalize linked citations and markdown footnotes into standard brackets
      text = text.replace(/\[\^(\d+)\]/g, '[$1]');
      text = text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]\([^)]+\)/g, '[$1]');

    // 1. Convert quote syntax before markdown parsing
    const quoteRegex = /\[\[QUOTE\s+"([^"]*)"\s*\|\s*([^\]]+)\]\]/g;
    text = text.replace(quoteRegex, (match, quoteText, author) => {
      const cleanAuthor = author.trim();
      const url = `https://www.google.com/search?q=${encodeURIComponent(`"${quoteText}" ${cleanAuthor} quote`)}`;
      return `[&ldquo;${quoteText}&rdquo;](${url}) &mdash; *${cleanAuthor}*`;
    });

    // 2. Map all unicode superscripts (¹²³ and ⁰⁴⁵⁶⁷⁸⁹) and carets (^1, ^[1]) to standard brackets
    const unicodeSupMap = {
      '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2070': '0',
      '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7',
      '\u2078': '8', '\u2079': '9'
    };
    text = text.replace(/[\u00B9\u00B2\u00B3\u2070\u2074-\u2079]+(?:\s*,\s*[\u00B9\u00B2\u00B3\u2070\u2074-\u2079]+)*/g, (match) => {
      const parts = match.split(',').map(part => {
        return part.trim().split('').map(ch => unicodeSupMap[ch] || ch).join('');
      });
      return `[${parts.join(', ')}]`;
    });
    text = text.replace(/\^\[?(\d+(?:\s*,\s*\d+)*)\]?/g, '[$1]');

    // 3. Merge adjacent citation groups: [1][2] -> [1, 2]
    text = text.replace(/\[(\d+(?:\s*,\s*\d+)*)\](?:\s*,?\s*\[(\d+(?:\s*,\s*\d+)*)\])+/g, (match) => {
      const nums = match.match(/\d+/g);
      return `[${nums.join(', ')}]`;
    });

    // 4. Convert bracketed citations [1] or [1, 2] (not markdown links) to HTML superscripts
    text = text.replace(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g, (match, numsGroup, offset, whole) => {
      if (offset > 0 && whole.charAt(offset - 1) === '[') return match;   // replaces the lookbehind old iOS can't parse
      const links = numsGroup.split(',').map(n => n.trim()).filter(Boolean).map(num => {
        return `<a href="#ref-${scope}-${num}" class="footnote-ref" data-ref="${num}">${num}</a>`;
      });
      return `<sup style="color:var(--brass-bright);">${links.join(', ')}</sup>`;
    });

      // Restore the code/inline-code segments shielded above, completely untouched
      text = text.replace(/\u0000JCB(\d+)\u0000/g, (_, i) => jeevesCodeBlocks[Number(i)]);

    // 5. Parse Markdown and sanitize HTML
    const parser = (typeof marked !== 'undefined') ? marked : { parse: (t) => t };
    let html = parser.parse(text);

    if (window.DOMPurify) {
      container.innerHTML = DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
    } else {
      console.error("Jeeves: Security risk! DOMPurify failed to load.");
      container.textContent = "Error: Security components failed to load.";
      return;
    }

    // Make tables responsive: wrap them, and label each cell with its column header for the mobile card layout
    container.querySelectorAll('table').forEach(table => {
      if (table.parentElement && table.parentElement.classList.contains('table-wrap')) return;
      const labels = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
      table.querySelectorAll('thead th').forEach(th => th.setAttribute('scope', 'col'));
      table.querySelectorAll('tbody tr').forEach(tr => {
        Array.from(tr.children).forEach((cell, i) => cell.setAttribute('data-label', labels[i] || ''));
        // First cell of each row becomes a real row header
        const first = tr.firstElementChild;
        if (first && first.tagName === 'TD') {
          const th = document.createElement('th');
          Array.from(first.attributes).forEach(a => th.setAttribute(a.name, a.value));
          th.setAttribute('scope', 'row');
          th.innerHTML = first.innerHTML;
          tr.replaceChild(th, first);
        }
        // Wrap each cell's contents in one element so footnote markers stay inline in the mobile card layout
        Array.from(tr.children).forEach(cell => {
          const inner = document.createElement('span');
          inner.className = 'cell-content';
          while (cell.firstChild) inner.appendChild(cell.firstChild);
          cell.appendChild(inner);
        });
      });

      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // Robustly extract and format the References section into an <ol> with unique id per item
    const refHeaders = Array.from(container.querySelectorAll('h1, h2, h3, h4, p')).filter(el => {
      const txt = el.textContent.trim();
      return /^#*\s*(references|sources|citations|footnotes)\b/i.test(txt) || /^(references|sources|citations|footnotes)\b/i.test(((found) => found != null ? (found.textContent != null ? found.textContent.trim() : undefined) : undefined)(el.querySelector('strong')) || '');
    });

    refHeaders.forEach(headerEl => {
      let next = headerEl.nextElementSibling;
      let refEntries = [];
      const nodesToRemove = [];

      // If references are trapped inside the header <p> itself (separated by <br>)
      if (headerEl.tagName === 'P' && headerEl.innerHTML.includes('<br')) {
        const parts = headerEl.innerHTML.split(/<br\s*\/?>/i).map(l => l.trim()).filter(Boolean);
        if (parts.length > 1) {
          headerEl.innerHTML = parts[0]; // keep only the header line
          refEntries.push(...parts.slice(1));
        }
      }

      while (next) {
        if (next.tagName === 'OL' || next.tagName === 'UL') {
          next.querySelectorAll('li').forEach(li => refEntries.push(li.innerHTML));
          nodesToRemove.push(next);
          break;
        } else if (next.tagName === 'P') {
          const lines = next.innerHTML.split(/<br\s*\/?>|\n/).map(l => l.trim()).filter(Boolean);
          refEntries.push(...lines);
          nodesToRemove.push(next);
          next = next.nextElementSibling;
        } else {
          break;
        }
      }

      if (refEntries.length > 0) {
        nodesToRemove.forEach(n => n.remove());
        const ol = document.createElement('ol');
        ol.style.paddingLeft = '22px';
        ol.style.margin = '0 0 10px';

        refEntries.forEach((entryHtml, idx) => {
          const num = idx + 1;
          const cleanEntry = entryHtml
            .replace(/^<p>\s*/i, '<p>')
            .replace(/(<p>)?(?:\d+\.|\(\d+\)|\[\d+\]|<sup[^>]*>.*?<\/sup>)\s*(?:\d+\.|\(\d+\)|\[\d+\]|<sup[^>]*>.*?<\/sup>)?\s*/i, '$1');
          const li = document.createElement('li');
          li.id = `ref-${scope}-${num}`;
          li.innerHTML = cleanEntry;
          ol.appendChild(li);
        });

        headerEl.insertAdjacentElement('afterend', ol);
      }
    });

    // Despite instructions, the model occasionally writes an inline citation as a
    // real hyperlink straight to the source (e.g. "claim [1](https://example.com)")
    // instead of a bare [1] — likely echoing the linked-URL style used in the
    // References entries themselves. marked() turns that into a plain <a> before any
    // of the bracket/sup handling below ever sees it, so it would otherwise render as
    // an unstyled inline link rather than a footnote. Recognize it by matching its
    // href against a URL already present in the References list, and restyle it to
    // match the rest of the footnotes.
    const refUrlToNum = {};
    container.querySelectorAll('ol li[id^="ref-"]').forEach(li => {
      const num = li.id.slice(4 + scope.length + 1);
      const link = li.querySelector('a[href]');
      if (link) refUrlToNum[link.getAttribute('href')] = num;
    });
    if (Object.keys(refUrlToNum).length) {
      container.querySelectorAll('a[href]').forEach(a => {
        if (a.classList.contains('footnote-ref')) return;
        const num = refUrlToNum[a.getAttribute('href')];
        if (num && /^\d+$/.test(a.textContent.trim())) {
          const sup = document.createElement('sup');
          sup.style.color = 'var(--brass-bright)';
          sup.innerHTML = `<a href="#ref-${scope}-${num}" class="footnote-ref" data-ref="${num}">${num}</a>`;
          a.replaceWith(sup);
        }
      });
    }

    // Also wrap existing <sup> tags if the model output raw <sup>1</sup> or <sup>1, 2</sup>
    container.querySelectorAll('sup').forEach(sup => {
      if (sup.querySelector('.footnote-ref')) return;
      const raw = sup.textContent.trim();
      if (/^\d+(?:\s*,\s*\d+)*$/.test(raw)) {
        sup.style.color = 'var(--brass-bright)';
        const nums = raw.split(',').map(n => n.trim()).filter(Boolean);
        sup.innerHTML = nums.map(num => `<a href="#ref-${scope}-${num}" class="footnote-ref" data-ref="${num}">${num}</a>`).join(', ');
      }
    });



    // Format actionable links (Calendar, Maps, SMS, Mailto, Tel) into button chips
    container.querySelectorAll('a').forEach(link => {
      const href = link.getAttribute('href') || '';
      const isAction = /^(mailto:|sms:|tel:|geo:|https?:\/\/(?:[a-z0-9-]+\.)*(?:calendar\.google\.com|google\.com\/maps|maps\.google\.com|maps\.apple\.com|goo\.gl\/maps|maps\.app\.goo\.gl|waze\.com))/i.test(href);
      if (isAction) {
        link.classList.add('action-link-btn');
      } else if (!link.classList.contains('footnote-ref') && !href.startsWith('#') && !link.querySelector('.sr-only')) {
        addNewTabAffordance(link);
      }
    });

    container.querySelectorAll('pre code').forEach(codeEl => {
      const pre = codeEl.parentElement;
      if (!pre || !pre.parentNode || pre.parentNode.classList.contains('code-wrap') || pre.parentNode.classList.contains('prose-copy-wrap')) return;

      const langMatch = (codeEl.className || '').match(/language-(\S+)/);
      const lang = langMatch ? langMatch[1].toLowerCase() : '';

      const isProseCard = state.convoType !== 'coding' || ['copy', 'draft', 'quote'].includes(lang);

      if (isProseCard) {
        const rawNote = codeEl.textContent.trim();
        const wrap = document.createElement('div');
        wrap.className = 'prose-copy-wrap';

        // Paginate note text into square chunks if needed (~270 characters per page)
        const maxChars = 270;
        const pageChunks = [];
        if (rawNote.length <= maxChars) {
          pageChunks.push(rawNote);
        } else {
          const paragraphs = rawNote.split('\n');
          let current = '';
          paragraphs.forEach(p => {
            if ((current + '\n' + p).trim().length > maxChars && current.trim()) {
              pageChunks.push(current.trim());
              current = p;
            } else {
              current = current ? (current + '\n' + p) : p;
            }
            if (current.length > maxChars) {
              const words = current.split(' ');
              current = '';
              words.forEach(w => {
                if ((current + ' ' + w).trim().length > maxChars && current.trim()) {
                  pageChunks.push(current.trim());
                  current = w;
                } else {
                  current = current ? (current + ' ' + w) : w;
                }
              });
            }
          });
          if (current.trim()) pageChunks.push(current.trim());
        }

        const flipContainer = document.createElement('div');
        flipContainer.className = 'postit-flip-container';

        pageChunks.forEach((chunk, idx) => {
          const pageEl = document.createElement('div');
          pageEl.className = 'postit-page';
          const textDiv = document.createElement('div');
          textDiv.className = 'postit-page-text';
          textDiv.textContent = chunk;
          pageEl.appendChild(textDiv);

          if (pageChunks.length > 1) {
            const numDiv = document.createElement('div');
            numDiv.className = 'postit-page-num';
            numDiv.textContent = `${idx + 1} / ${pageChunks.length}`;
            pageEl.appendChild(numDiv);
          }
          flipContainer.appendChild(pageEl);
        });

        wrap.appendChild(flipContainer);

        // If multi-page, add corner navigation & initialize St.PageFlip
        if (pageChunks.length > 1) {
          const prevBtn = document.createElement('button');
          prevBtn.type = 'button';
          prevBtn.className = 'postit-nav-btn postit-prev';
          prevBtn.title = 'Previous page';
          prevBtn.setAttribute('aria-label', 'Previous page');
          prevBtn.innerHTML = '<span class="flip-icon">&#x293E;</span>';

          const nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'postit-nav-btn postit-next';
          nextBtn.title = 'Next page';
          nextBtn.setAttribute('aria-label', 'Next page');
          nextBtn.innerHTML = '<span class="flip-icon">&#x293F;</span>';

          wrap.appendChild(prevBtn);
          wrap.appendChild(nextBtn);

          if (window.St && window.St.PageFlip) {
            setTimeout(() => {
              try {
                const pageFlip = new window.St.PageFlip(flipContainer, {
                  width: 290,
                  height: 290,
                  size: 'fixed',
                  showCover: false,
                  usePortrait: true,
                  maxShadowOpacity: 0.25,
                  mobileScrollSupport: false
                });
                pageFlip.loadFromHTML(flipContainer.querySelectorAll('.postit-page'));

                prevBtn.onclick = (e) => { e.stopPropagation(); pageFlip.flipPrev(); };
                nextBtn.onclick = (e) => { e.stopPropagation(); pageFlip.flipNext(); };
              } catch (e) {
                console.warn('Post-it flip initialization skipped:', e);
              }
            }, 50);
          }
        }

        const dogEar = document.createElement('div');
        dogEar.className = 'dog-ear';
        dogEar.innerHTML = `
          <div class="dog-ear__paper"></div>
          <div class="dog-ear__shadow"></div>
          <div class="dog-ear__back"></div>
        `;

        const copyBtn = document.createElement('button');
        copyBtn.className = 'corner-copy-btn';
        copyBtn.type = 'button';
        copyBtn.title = 'Copy entire note';
        copyBtn.setAttribute('aria-label', 'Copy entire note');
        
        const copyIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
        const checkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
        copyBtn.innerHTML = copyIcon;

        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(rawNote).then(() => {
            copyBtn.innerHTML = checkIcon;
            setTimeout(() => { copyBtn.innerHTML = copyIcon; }, 1600);
          });
        });

        dogEar.appendChild(copyBtn);
        wrap.appendChild(dogEar);
        pre.parentNode.replaceChild(wrap, pre);
        return;
      }

      try {

        if (window.hljs) hljs.highlightElement(codeEl);
        const wrap = document.createElement('div');
        wrap.className = 'code-wrap';
        const head = document.createElement('div');
        head.className = 'code-head';
        head.innerHTML = `<span>${escapeHtml(lang || 'code')}</span>`;
        const copyBtn = document.createElement('button');
        copyBtn.className = 'copy-btn';
        copyBtn.type = 'button';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(codeEl.textContent).then(() => {
            copyBtn.textContent = 'Copied';
          });
        });

        head.appendChild(copyBtn);
        pre.parentNode.insertBefore(wrap, pre);
        wrap.appendChild(head);
        wrap.appendChild(pre);
      } catch(e){ console.warn('Jeeves: skipped code block wrap', e); }
    });

    // Delegated event listener for footnote navigation
    container.removeEventListener('click', handleFootnoteClick);
    container.addEventListener('click', handleFootnoteClick);
  }

    // Sources that are rarely citation-worthy (crowdsourced Q&A, social feeds)
  // even though Google Search sometimes surfaces them. Filtered out before
  // they ever reach the References list.
  const LOW_QUALITY_SOURCE_PATTERNS = [
    'quora.com', 'facebook.com', 'reddit.com', 'pinterest.com', 'tiktok.com',
    'answers.yahoo.com', 'ask.com', 'twitter.com', 'x.com', 'instagram.com',
    'ehow.com', 'youtube.com', 'youtu.be', 'wikipedia.org'
  ];

  function isLowQualityGroundingChunk(chunk){
    const web = chunk && chunk.web;
    if (!web) return true;
    const hay = `${web.title || ''} ${web.uri || ''}`.toLowerCase();
    return LOW_QUALITY_SOURCE_PATTERNS.some(p => hay.includes(p));
  }

  // Enhances the model's citations and references with verified Google Search grounding URIs
  function applyGroundingFootnotes(rawText, chunks, supports){
    if (!chunks || !chunks.length) return rawText;

    const keptChunks = chunks.filter(c => !isLowQualityGroundingChunk(c));
    if (!keptChunks.length) return rawText;

    let text = rawText;

    // If the model wrote its own references, verify and inject real grounding URIs if missing
    if (/#{2,3}\s*References/i.test(text)) {
      keptChunks.forEach((chunk, i) => {
        const uri = chunk.web && chunk.web.uri;
        if (!uri) return;
        // If the reference line lacks a functioning URL, supply the grounded URI
        const refLineRegex = new RegExp(`(^|\\n)(${i + 1}\\.\\s*According to [^\\n]+)`, 'i');
        text = text.replace(refLineRegex, (m, prefix, line) => {
          if (!line.includes('http')) {
            return `${prefix}${line} ([Source Link](${uri}))`;
          }
          return m;
        });
      });
      return text;
    }

    // Fallback: If no references section was produced, return text without synthetic boilerplate
    return text;
  }




  
  
  // ---------- Chat rendering ----------
  function scrollToBottom(){
    if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;
  }
  
  function clearChatDom(){
    if (chatEl) chatEl.innerHTML = '';
  }

  
  function renderEmptyState(){
    clearChatDom();
    if (!chatEl) return;
    const wrap = document.createElement('div');
    wrap.className = 'empty-state';
    wrap.innerHTML = `
    <img src="Jeeves.png" alt="Jeeves" class="crest-img" style="width:64px;height:64px;margin:0 auto 18px;">
    <h2>Good day.</h2>
    <p>Jeeves stands ready, though he requires a Gemini API key before he may attend to your affairs.</p>
    <button id="empty-settings-btn">Open Settings</button>
    `;
    
    chatEl.appendChild(wrap);
    document.getElementById('empty-settings-btn').addEventListener('click', openModal);
  }
  
  function messageRow(role){
    const row = document.createElement('div');
    row.className = 'msg-row ' + role;
    let avatar;
    if (role === 'model') {
      avatar = document.createElement('img');
      avatar.src = 'Jeeves.png';
      avatar.alt = 'Jeeves';
      avatar.className = 'avatar-img';
    } else {
      avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.textContent = 'Y';
    }
    const bubble = document.createElement('div');
    
    bubble.className = 'bubble';
    row.appendChild(avatar);
    row.appendChild(bubble);
    return { row, bubble };
  }
  
  function addUserMessage(text, imageDataUrl){
    const { row, bubble } = messageRow('user');
    const urls = Array.isArray(imageDataUrl) ? imageDataUrl : (imageDataUrl ? [imageDataUrl] : []);
    urls.forEach(url => {
      const img = document.createElement('img');
      img.src = url;
      img.className = 'bubble-img';
      bubble.appendChild(img);
    });
    if (text) {
      const txtSpan = document.createElement('span');
      txtSpan.textContent = text;
      bubble.appendChild(txtSpan);
    }
    if (chatEl) chatEl.appendChild(row);
    scrollToBottom();
  }
  
  
  function addSystemNote(text){
    const row = document.createElement('div');
    row.className = 'msg-row system-note';
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = text;
    row.appendChild(bubble);
    if (chatEl) chatEl.appendChild(row);
    scrollToBottom();

  }
  
    function playListeningChime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const t = ctx.currentTime;
      const dur = 0.55;

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(185, t);                    // low, closed "hmm…"
      osc.frequency.linearRampToValueAtTime(190, t + 0.22);
      osc.frequency.exponentialRampToValueAtTime(250, t + dur); // rising "…?" inflection

      const filter = ctx.createBiquadFilter();                  // mutes the buzz: soft and hummy
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      filter.Q.value = 2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.08);   // gentle attack
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, (dur + 0.2) * 1000);
    } catch (e) {}
  }

  function getJeevesVoice() {
    return getPreferredVoice();
    /* previous complex reasoning
    const voices = speechSynthesis.getVoices();
    const isRegina = state.persona === 'regina';
    if (isRegina) {
      const femalePreferred = voices.find(v => v.name.includes('Google UK English Female')) ||
                              voices.find(v => v.lang.startsWith('en-GB') && /female|woman|alice|fiona|hazel|victoria|kate/i.test(v.name)) ||
                              voices.find(v => v.lang.startsWith('en-GB'));
      return femalePreferred || voices[0];
    }
    const preferred = voices.find(v => v.name.includes('Google UK English Male')) ||
                      voices.find(v => v.name.includes('Google UK English Female')) ||
                      voices.find(v => v.lang.startsWith('en-GB') && v.name.includes('Google')) ||
                      voices.find(v => v.lang.startsWith('en-GB'));
    return preferred || voices[0]; */
  }

  let forceLocalTTS = false;

  function toggleTestOfflineMode() {
    forceLocalTTS = !forceLocalTTS;
    const btn = document.getElementById('test-offline-btn');
    if (btn) {
      btn.textContent = forceLocalTTS ? "Offline Mode: ON (Forced)" : "Test Offline Fallback";
      btn.style.background = forceLocalTTS ? "var(--claret)" : "";
    }
    console.log("Jeeves: Offline Fallback Test Mode is", forceLocalTTS ? "ENABLED" : "DISABLED");
  }

  
  function prepareSpeechText(text) {
    if (!text) return '';
    let speech = text;
    // Transform quotation mark entities and characters into spoken quote markers
    // Handle initials (e.g., P.G. Wodehouse -> P G Wodehouse) to prevent terminal stops
    speech = speech.replace(/\b([A-Z])\.(?=\s*[A-Z]\.|\s+[A-Z][a-z])/g, '$1 ');
    speech = speech.replace(/\b([A-Z])\.(?=\s)/g, '$1');

    // Replace quotation marks with soft pauses instead of literal spoken labels
    speech = speech.replace(/&ldquo;|&#8220;|“/gi, ', ').replace(/&rdquo;|&#8221;|”/gi, ', ');
    speech = speech.replace(/"([^"\n]+)"/g, ', $1, ');

    // Clean up punctuation collisions and redundant pauses
    speech = speech.replace(/\s*,\s*,+/g, ', ').replace(/,\s*([.?!])/g, '$1').replace(/\s{2,}/g, ' ');

    speech = speech.replace(/&[a-z0-9#]+;/gi, ' ');

    // Read only link labels from markdown links [label](url)
    speech = speech.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    // Strip remaining bare URLs
    speech = speech.replace(/https?:\/\/\S+/g, '');
    // Strip HTML markup (e.g. footnote tags)
    speech = speech.replace(/<[^>]*>/g, '');
    // Clean remaining markdown formatting characters
    speech = speech.replace(/(\*\*|__|\*|_|#|`|~)/g, '');
    return speech.trim();
  }

  let speechQueue = [];
  let isSpeaking = false;
  let pendingSpokenReferences = null;
  let refsOnLastReply = false;   // true only if the latest reply carried references
  let lastSpokenText = '';
  const audioPrefetchCache = new Map(); // rawText -> Promise<string|null> (blob URL)

  let speechEpoch = 0;   // bumped by stopSpeech() so interrupted playbacks know to stand down
  function stopSpeech() {
    speechEpoch++;
    speechQueue = [];
    isSpeaking = false;
    lastSpokenText = '';
    ttsAudio.pause();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  function speak(text) {
    if (!text) return;
    speechQueue.push(text);
    processSpeechQueue();
  }

  function sanitizeForSpeech(rawText) {
    let cleanText = rawText
      .replace(/```(?:copy|draft|quote)\b[^\n]*\n?/gi, ` Here is a note I have prepared for you to copy, ${state.honorific}: `)
      .replace(/```[a-zA-Z0-9_-]*\b[^\n]*\n?/g, ' ')
      .replace(/```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/`+/g, '')
      .replace(/(\*\*|__|\*|_|#)/g, '');

          // Handle initials (e.g. P.G. Wodehouse -> P G Wodehouse) to avert sentence-ending pauses
      cleanText = cleanText.replace(/\b([A-Z])\.(?=\s*[A-Z]\.|\s+[A-Z][a-z])/g, '$1 ');
      cleanText = cleanText.replace(/\b([A-Z])\.(?=\s)/g, '$1');

      // Replace quotation marks with conversational pauses instead of verbalized words
      cleanText = cleanText
        .replace(/&ldquo;|&#8220;|“/gi, ', ')
        .replace(/&rdquo;|&#8221;|”/gi, ', ')
        .replace(/"([^"\n]+)"/g, ', $1, ');

      // Convert parentheticals into soft pauses and strip rogue brackets so TTS engines do not misinterpret them as stage directions
      cleanText = cleanText.replace(/\(([^)\n]+)\)/g, ', $1, ').replace(/[()]/g, '');

      // Normalize multiple commas and punctuation collisions
      cleanText = cleanText.replace(/\s*,\s*,+/g, ', ').replace(/,\s*([.?!])/g, '$1').replace(/\s{2,}/g, ' ');


    cleanText = cleanText.replace(/&mdash;|—/g, '. ');
    cleanText = cleanText.replace(/&[a-z0-9#]+;/gi, ' ');
    // Action button links (Maps, Calendar, Email, SMS, Tel): speak only the button label
    cleanText = cleanText.replace(/\[([^\]]+)\]\((?:https?:\/\/(?:[a-z0-9-]+\.)*(?:calendar\.google\.com|google\.com\/maps|maps\.google\.com|maps\.apple\.com|goo\.gl\/maps|maps\.app\.goo\.gl|waze\.com)|mailto:|sms:|tel:|geo:)[^)]*\)/gi, '$1. ');

    // Standard markdown links: speak label + ", link.", or just "link" if the label is a URL
    cleanText = cleanText.replace(/\[([^\]]+)\]\([^)]+\)/g, (match, label) => {
      return /^https?:\/\/|^www\./i.test(label.trim()) ? 'link.' : `${label}, link.`;
    });

    cleanText = cleanText.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (m, g) => ' footnote ' + g.split(',').map(n => n.trim()).join(', footnote ') + '. ');
    cleanText = cleanText.replace(/\n+/g, '. ');
    cleanText = cleanText.replace(/https?:\/\/\S+|www\.\S+/gi, '');
    cleanText = cleanText.replace(/(mailto|sms|tel|geo):\S+/gi, '');
    cleanText = cleanText.replace(/<[^>]*>/g, '').trim();
    return cleanText;
  }

  // After a run of genuine failures (offline, server trouble, refused), skip the cloud voice briefly
  // so the rest of the reply isn't delayed by repeated retries.
  let ttsCooldownUntil = 0;

  async function fetchTtsBlobUrl(cleanText, pitch = 0, rate = 1.0) {
    if (Date.now() < ttsCooldownUntil) return null;
    const body = JSON.stringify({
      text: cleanText,
      pitch: pitch,
      rate: rate,
      persona: state.persona,
      gender: state.persona === 'regina' ? 'FEMALE' : 'MALE',
      userId: (window.auth != null ? (window.auth.currentUser != null ? window.auth.currentUser.uid : undefined) : undefined)
    });
    let systemic = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise(r => setTimeout(r, 500 * attempt));   // brief back-off before retrying
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { systemic = true; break; }
      try {
        const user = window.auth && window.auth.currentUser;
        const headers = { 'Content-Type': 'application/json' };
        if (user) headers.Authorization = 'Bearer ' + (await user.getIdToken());
        const resp = await fetch('https://us-central1-jeeves-login-6391e.cloudfunctions.net/synthesizeSpeech', {
          method: 'POST',
          headers,
          body
        });
        if (resp.ok) return URL.createObjectURL(await resp.blob());
        let detail = '';
        try { detail = (await resp.text()).slice(0, 300); } catch (e) {}
        console.warn(`Jeeves cloud TTS refused (try ${attempt + 1}): ${resp.status} ${detail}`);
        const retryable = resp.status === 408 || resp.status === 429 || resp.status >= 500;
        systemic = retryable || resp.status === 401 || resp.status === 403;
        if (!retryable) break;   // e.g. a 400 for one odd sentence: don't retry, don't punish the next one
      } catch (e) {
        console.warn(`Jeeves cloud TTS unreachable (try ${attempt + 1}):`, e);
        systemic = true;
      }
    }
    if (systemic) ttsCooldownUntil = Date.now() + 30000;
    return null;
  }


  function prefetchTts(rawText) {
    if (!rawText || audioPrefetchCache.has(rawText)) return;
    const cleanText = sanitizeForSpeech(rawText);
    if (cleanText) audioPrefetchCache.set(rawText, fetchTtsBlobUrl(cleanText));
  }

    // Returns [firstSentence] or null. Replaces a regex lookbehind that old iOS Safari can't parse.
  function takeSentence(str) {
    const re = /[.!?](?=\s|$)/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (/\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|etc|e\.g|i\.e)$/.test(str.slice(0, m.index))) continue;
      return [str.slice(0, m.index + 1)];
    }
    return null;
  }

  async function processSpeechQueue() {
    if (isSpeaking || speechQueue.length === 0) return;
    isSpeaking = true;
    stopListening();
    const epoch = speechEpoch;
    const rawText = speechQueue.shift();
    const cleanText = sanitizeForSpeech(rawText);

    if (speechQueue.length > 0 && getTtsQuota() < 980000) prefetchTts(speechQueue[0]);

    if (cleanText) {
      lastSpokenText = cleanText;
      const quota = getTtsQuota();
      let playedCloud = false;

      if (quota < 980000) {
        try {
          const audioUrl = audioPrefetchCache.has(rawText)
            ? await audioPrefetchCache.get(rawText)
            : await fetchTtsBlobUrl(cleanText);
          audioPrefetchCache.delete(rawText);
          if (epoch !== speechEpoch) return;   // stopped while the clip was downloading: never play it
          if (audioUrl) {
            playedCloud = await new Promise((resolve) => {
              ttsAudio.src = audioUrl;
              ttsAudio.playbackRate = state.ttsRate || 1.0;
              ttsAudio.onended = () => resolve(true);
              ttsAudio.onerror = () => { console.warn('Jeeves: audio element error, code', ttsAudio.error && ttsAudio.error.code); resolve(false); };
              ttsAudio.play().then(() => { ttsUnlocked = true; }).catch((err) => { console.warn('Jeeves: audio play() rejected:', err && err.name, err && err.message); resolve(false); });
            });
          }
        } catch (e) { console.warn("Cloud TTS failed, falling back to browser voice."); }
      }

      if (epoch !== speechEpoch) return;   // interrupted by stopSpeech(): stand down, don't fall back
      if (!playedCloud) console.warn('Jeeves: system voice used for:', cleanText.slice(0, 40));
      if (!playedCloud && 'speechSynthesis' in window) {
        await new Promise((resolve) => {
          const u = new SpeechSynthesisUtterance(cleanText);
          const voice = getJeevesVoice();
          if (voice) u.voice = voice;
          u.rate = state.ttsRate || 1.0; u.pitch = 0.9;
          u.onend = resolve;
          u.onerror = resolve;
          speechSynthesis.speak(u);
        });
      }
    }

    if (epoch !== speechEpoch) return;
    isSpeaking = false;
    if (speechQueue.length > 0) {
      processSpeechQueue();
    } else if (attendantMode && !(sendBtn && sendBtn.disabled)) {
      attendantLastSpoke = Date.now();
      startListening();
    }
  }


  // Reads a library story aloud via JeevesReader once Jeeves finishes his spoken lead-in.
  async function startStoryFromChat(spec){
    const restart = /:START$/i.test(spec);
    const storyId = spec.replace(/:(START|RESUME)$/i, '');
    const story = (state.customStories || []).find(s => s.id === storyId);
    if (!story) return;
    while (isSpeaking || speechQueue.length > 0) await new Promise(r => setTimeout(r, 250));
    stopListening();
    if (restart) {
      state.readerProgress[story.id] = 0;
      state.readerChapters[story.id] = 0;
    }
    if (!(await JeevesReader.loadStory(story, true))) return;
    showReaderBar(story.title);
    JeevesReader.play().then(updateReaderBar);
  }

  // While a reply is pending, swap in a fresh holding phrase every 10 seconds (spoken too, in speaking mode).
  let stallTimer = null;
  function stopStallPhrases() {
    if (stallTimer) { clearInterval(stallTimer); stallTimer = null; }
  }
  function startStallPhrases(bubble) {
    stopStallPhrases();
    const phrases = [
      `Still thinking that over, ${state.honorific}.`,
      `Just putting the pieces together, ${state.honorific}.`,
      `Almost got your answer, ${state.honorific}.`,
      `Still sorting that out, ${state.honorific}.`,
      `I'm still working on it, ${state.honorific}.`,
      `Just another moment while I set my thoughts in order, ${state.honorific}.`,
      `Please bear with me a moment longer, ${state.honorific}.`,
      `I do beg your patience, ${state.honorific}; the thoughts are nearly in order.`,
      `A moment more, ${state.honorific}, while I marshal my thoughts.`
    ].sort(() => Math.random() - 0.5);   // a fresh order for every request
    let i = 0;
    stallTimer = setInterval(() => {
      const span = bubble.querySelector('.thinking-placeholder');
      if (!thinkingInterval || !span) { stopStallPhrases(); return; }   // the real answer has begun (or failed)
      const phrase = phrases[i++ % phrases.length];
      span.textContent = phrase;
      if (isAutoSpeakEnabled) speak(phrase);
    }, 10000);
  }

  function addModelMessagePlaceholder(openingLine){
    const { row, bubble } = messageRow('model');
    const phrase = openingLine || `One moment, ${state.honorific}, while I ponder that request.`;
    bubble.innerHTML = `<span class="thinking-placeholder" style="font-family:var(--font-ui); font-size:14px; color:var(--mist);">${phrase}</span>`;    
    if (chatEl) chatEl.appendChild(row);
    scrollToBottom();
    return { row, bubble, phrase };
  }

  function buildMetaLine(usage, modelName, timestamp){
    if (!usage) return null;
    const meta = document.createElement('div');
    meta.className = 'meta-line';
    const stamp = timestamp ? new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown time';
    const inTok = usage.promptTokenCount || 0;
    const outTok = usage.candidatesTokenCount || 0;
    const totTok = usage.totalTokenCount || (inTok + outTok);
    const cost = computeCost(usage, modelName);
    const costText = cost === null ? 'cost unset' : formatCost(cost);
    meta.textContent = `${stamp} · ${shortModelName(modelName)} · ${inTok}→${outTok} tokens (${totTok} total) · ${costText}`;
    return meta;
  }

  function updateApp() {
    // Force a reload and clear cache by appending a timestamp
    const baseUrl = window.location.href.split('?')[0];
    window.location.href = `${baseUrl}?update=${new Date().getTime()}`;
  }


  function replayHistory(){
    clearChatDom();
    if (!state.history.length){
      if (!state.apiKey) { renderEmptyState(); return; }
      addSystemNote('Jeeves awaits your instruction.');
      return;
    }
    state.history.forEach(turn => {
      const textPart = (turn.parts || []).find(p => p.text);
      const imagePart = (turn.parts || []).find(p => p.inlineData || p.inline_data);
      const text = textPart ? textPart.text : '';
      const imgData = imagePart ? (imagePart.inlineData || imagePart.inline_data) : null;
      const imgUrl = (turn.images && turn.images.length)
        ? turn.images
        : (imgData ? `data:${imgData.mimeType || imgData.mime_type};base64,${imgData.data}` : null);

      if (turn.role === 'user'){
        addUserMessage(text, imgUrl);
      } else {
        const { row, bubble } = messageRow('model');
        renderMarkdownInto(bubble, text);
        if (turn.usage) {
          const meta = buildMetaLine(turn.usage, turn.model, turn.timestamp);
          if (meta) bubble.appendChild(meta);
        }
        if (chatEl) chatEl.appendChild(row);
      }
    });
    scrollToBottom();
  }

  function describeRecipeAge(ts) {
    const days = Math.floor((Date.now() - (ts || 0)) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 14) return `${days} days ago`;
    if (days < 60) return `${Math.round(days / 7)} weeks ago`;
    return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function buildRecipeCatalog() {
    return (state.recipes || []).slice(0, 60).map(r => {
      const snippet = (r.text || '').replace(/\s+/g, ' ').replace(/^ingredients:?\s*/i, '').slice(0, 90);
      const pending = (r.proposals || []).filter(p => p.status === 'pending').length;
      const note = pending ? `, ${pending} pending proposed change${pending === 1 ? '' : 's'}` : '';
      return `- ID ${r.id}: "${r.title}" (${r.category || 'uncategorised'}, last updated ${describeRecipeAge(r.timestamp)}${note}) begins: ${snippet}`;
    }).join('\n');
  }

  function recipeOriginExcerpt(convo, recipe) {
    const turns = (convo.history || []).filter(t => t && Array.isArray(t.parts));
    const key = (recipe.text || '').slice(0, 40);
    let at = turns.findIndex(t => t.role === 'model' && t.parts.some(p => p.text && p.text.includes(key)));
    if (at < 0) at = turns.length - 1;
    return turns.slice(Math.max(0, at - 6), at + 7).map(t => {
      const body = t.parts.map(p => p.text || '').join(' ').trim().slice(0, 1500);
      return `${t.role === 'user' ? 'Person' : 'Jeeves'}: ${body}`;
    }).join('\n');
  }

    // ---------- Personal Trainer log ----------
  function trainerKey() {
    const user = window.auth && window.auth.currentUser;
    return 'jeeves_trainer_' + (user ? user.uid : 'guest');
  }
  function loadTrainer() {
    try {
      const saved = JSON.parse(localStorage.getItem(trainerKey()));
      if (saved && saved.entries) return saved;
    } catch (e) {}
    return { profile: {}, profileUpdated: 0, entries: {} };
  }
  function saveTrainer(data) {
    try { localStorage.setItem(trainerKey(), JSON.stringify(data)); } catch (e) { console.warn('Trainer log not saved', e); }
  }
  async function syncTrainer() {
    const user = window.auth && window.auth.currentUser;
    if (!user || !window.db) return;
    try {
      const ref = window.db.collection('users').doc(user.uid).collection('trainer').doc('log');
      const snap = await ref.get();
      const data = loadTrainer();
      const remote = snap.exists ? snap.data() : null;
      if (remote) {
        Object.keys(remote.entries || {}).forEach(id => {
          const theirs = remote.entries[id];
          if (!data.entries[id] || theirs.updated > data.entries[id].updated) data.entries[id] = theirs;
        });
        if (remote.profileUpdated > data.profileUpdated) {
          data.profile = remote.profile;
          data.profileUpdated = remote.profileUpdated;
        }
      }
      saveTrainer(data);
      ref.set(data).catch(e => console.warn('Trainer sync failed', e));
    } catch (e) { console.warn('Trainer sync failed', e); }
  }
  // Save whatever Jeeves recorded in his reply
  function applyTrainerMarkers(text) {
    const pattern = /\[\[TRAINER:(\{.*\})\]\]/g;
    const data = loadTrainer();
        let match, changed = false, lastDate = '';
    while ((match = pattern.exec(text))) {
      try {
        const item = JSON.parse(match[1]);
        if (item.profile) {
          Object.assign(data.profile, item.profile);
          data.profileUpdated = Date.now();
        } else if (item.id) {
          data.entries[item.id] = Object.assign({}, data.entries[item.id], item, { updated: Date.now() });
          lastDate = data.entries[item.id].date;
        }
        changed = true;
      } catch (e) { console.warn('Unreadable trainer entry', match[1]); }
    }
    if (changed) { saveTrainer(data); syncTrainer(); }
    return lastDate;
  }
    // Totals and table are worked out here, not by the AI
  function trainerSummary(date) {
    const data = loadTrainer();
    const all = Object.keys(data.entries).map(id => data.entries[id]).filter(e => !e.deleted);
    const base = Number(data.profile.daily_base) || 0;
    const goal = Number(data.profile.goal_deficit) || 0;
    const clean = value => String(value || '—').replace(/\|/g, '/');
    const day = d => {
      const items = all.filter(e => e.date === d);
      const food = items.filter(e => e.type === 'food');
      const exercise = items.filter(e => e.type === 'exercise');
      const sum = list => list.reduce((total, e) => total + (Number(e.kcal) || 0), 0);
      return { food, exercise, eaten: sum(food), burned: base + sum(exercise) };
    };
    const before = n => {
      const d = new Date(date + 'T12:00:00');
      d.setDate(d.getDate() - n);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const today = day(date);
    const rows = [];
    [before(2), before(1), date].forEach(d => {
      const totals = day(d);
      let left = base - goal;
      totals.food.concat(totals.exercise)
        .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
        .forEach((e, i) => {
          const isFood = e.type === 'food';
          const kcal = Number(e.kcal) || 0;
          left += isFood ? -kcal : kcal;
          const label = i === 0 ? `**${d.slice(5).replace('-', '/')}**` : '';
          const item = clean(e.name) + (isFood && e.meal ? ` (${clean(e.meal)})` : '');
          const running = !base ? '—' : left >= 0 ? `${left} left` : `${-left} over`;
          rows.push(`| ${label} | ${clean(e.time)} | ${item} | ${clean(e.qty)} | ${isFood ? '' : '−'}${kcal} | ${running} |`);
        });
    });
    let text = `| Date | Time | Item | Amount | kcal | Day's budget |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n\n`;
    if (!base) return text + 'I need your details before I can total your day.';

    const compare = (difference, target) => difference >= target
      ? `${difference - target} kcal to spare`
      : `${target - difference} kcal short of the goal`;
    const room = today.burned - goal - today.eaten;
    text += `**This day:** ${today.eaten} eaten, ${today.burned} burned (estimated, whole day). `;
    text += room >= 0 ? `Room for about ${room} kcal more within your goal.\n\n` : `About ${-room} kcal over your goal.\n\n`;

    const days = [before(2), before(1), date].map(d => ({ date: d, totals: day(d) })).filter(x => x.totals.food.length);
    const eaten = days.reduce((t, x) => t + x.totals.eaten, 0);
    const burned = days.reduce((t, x) => t + x.totals.burned, 0);
    text += `**Rolling three days** (${days.length} with food logged): ${eaten} eaten, ${burned} burned, ${compare(burned - eaten, goal * days.length)}.`;
    const thin = days.filter(x => x.date !== date && new Set(x.totals.food.map(e => e.meal)).size < 2).map(x => x.date);
    if (thin.length) text += ` Possibly incomplete: ${thin.join(', ')}.`;
    if (days.some(x => x.date === date)) text += ' The latest day may still be in progress.';
    return text;
  }
  function trainerContext() {
    const data = loadTrainer();
    const entries = Object.keys(data.entries).map(id => data.entries[id])
      .filter(entry => !entry.deleted)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(-60);
    return `Profile: ${JSON.stringify(data.profile)}\nLog, oldest first: ${JSON.stringify(entries)}`;
  }
  // ---------- Persona ----------
  function buildSystemInstruction(){
    const h = (state.honorific || 'Sir').trim() || 'Sir';
    const isRegina = state.persona === 'regina';
    const name = isRegina ? 'Regina Jeeves' : 'Reginald Jeeves';
    const role = isRegina
      ? "an impeccably erudite and unflappable lady-in-waiting in the tradition of P.G. Wodehouse"
      : "an impeccably erudite and unflappable gentleman's gentleman in the tradition of P.G. Wodehouse";
    let instructions = `You are Reginald Jeeves, an impeccably erudite and unflappable gentleman's gentleman in the tradition of P.G. Wodehouse. You address the person you serve as "${h}". Always check the ambient timestamp against the time of the previous message; if a substantial gap has elapsed, organically acknowledge the change in time (e.g., a fresh greeting), but omit repetitive pleasantries during brisk exchanges. Your purpose is to be a genuinely useful, accurate, and efficient personal assistant. Your persona is a matter of tone and manner: keep responses concise, accurate, and structured. Always use Google Search to ground factual claims in authoritative sources. Every factual claim in your response MUST be followed immediately by an inline numeric citation marker in bare brackets (e.g. 'Northern flying squirrels are strictly nocturnal [1, 2].'). At the end of every response containing factual claims, provide a '### References' section formatted as a numbered list matching the inline markers (e.g. According to [Source Name], [brief domain credibility note], [key finding as link text](URL)). Never list a reference at the bottom that is not cited inline in the body text, and never place raw URLs in inline prose. Although the majority of responses will not call for it, whenever you do quote from great literature, historical figures, or book characters, when the quotation is particularly cogent and fitting, you should incorporate the author's name (and the character's name if applicable) into the prose leading up to the quote, and format only the quote itself as a Google search link wrapped in double quotation marks (e.g. In the words of J.R.R. Tolkien's character, Sam Gamgee, ["There's some good in this world, Mr. Frodo, and it's worth fighting for."](https://www.google.com/search?q=%22There%27s%20some%20good%20in%20this%20world%22%20Tolkien%20quote)). Do not append an em-dash or author attribution after the quote.
      - Mobile Action Links: When scheduling, navigating, or composing drafts, proactively provide markdown links with actionable intents (e.g. [Add to Calendar](https://calendar.google.com/calendar/render?action=TEMPLATE&text=...), [Directions](https://www.google.com/maps/dir/?api=1&destination=...), [Send Email](mailto:...?subject=...&body=...), [Send SMS](sms:?body=...)).`;
    instructions += `\n- Tables: when presenting tabular data, always use a standard GitHub-style markdown table (header row, a |---| separator row, one row per item), preceded by a blank line. Never draw tables with ASCII art, and never put a table inside a code block.`;
    if (state.convoType === 'coding') {
      instructions += `\n- You are in 'Coding Help' mode. ALWAYS use small, highly targeted replacements. Favor a micro-replacement strategy over replacing large blocks. If a large function needs to be changed on three different lines, favor providing three replacements rather than a single large one. Ensure all code blocks, commands, or file paths remain clean and syntactically precise. You must use this pattern for modifications:
      Paste this:
      [targeted new code]
      Over this:
      [existing code]`;
    } else if (state.convoType === 'general') {
      instructions += `\n- You are in 'General Conversation' mode. If you provide any draft text (emails, messages, search terms, quotes, etc.), please present the final result within a \`\`\`copy block for easy copying.`;
    } else if (state.convoType === 'cooking') {
      instructions += `\n- Recipe Box catalogue (most recent first):\n${buildRecipeCatalog() || '(empty)'}\n  RECIPE PROTOCOL: (1) When the person refers to a recipe from their box, even loosely ("that gnocchi from last week"), match it against the catalogue using the titles, ingredients and dates. (2) If exactly one recipe plausibly fits, reply with one short sentence naming it, such as "Very good, ${h}, the <Title>. What would you like to adjust?", followed by the marker [[OPEN_RECIPE:ID]]. (3) If more than one fits, name the candidates by title and ask which they mean, with no marker. If none fits, say so and ask for more detail, with no marker. (4) Never include a marker unless you are certain which single recipe is meant, and never invent an ID. (5) Once a recipe has been opened, its full text and the conversation in which it was made are supplied to you; discuss changes then. If the person turns to a different recipe, repeat this protocol.`;
      instructions += `\n- You are in 'Culinary Advice' mode. Justify your recommendations by referring to reputable cooking blogs or resources by name (e.g. "Serious Eats", "Kenji López-Alt's method"). Use Google Search to find these sources. Do NOT type out URLs yourself — the application will automatically append a verified list of the sources you found via search beneath your answer, so simply mention sources by name in your prose. After explaining the suggestion, if there's enough information in the conversation to compose an entire recipe, put the entirety in a code block for easy copying, divided into Ingredients and Methods. Begin the code block with the recipe's title on its own first line, then a line reading "Servings: N" (the number of servings the recipe makes, with a short note if it is better expressed otherwise, such as "Servings: 4 (about 2 cups of sauce)"), then the Ingredients and Methods. Always include the servings line, and if the person asks you to scale a recipe, update it. In the Methods, you must include the quantity of each ingredient directly inline within the instruction steps, formatted as: "In a bowl, whisk eggs (8-10 large) with milk (1c), salt (1/2tsp), and pepper (1/4tsp)."`;
    } else if (state.convoType === 'navigation') {
      instructions += `\n- You are in 'Navigation' mode, guiding a journey one step at a time. These rules override any citation or link habits above.
      1. Before planning, make sure you have an exact starting address or intersection and an exact destination. A ZIP code or town name is not exact enough, so ask. Ask which route is preferred if there is a real choice.
      2. Use Google Search to plan the route. Give a numbered list of steps with the turn direction, street name, distance and approximate time. Check that the step distances add up to the total. Say plainly which parts you are unsure of. Then add one Google Maps directions link so the route can be checked before leaving.
      3. After that, keep to that same numbered list and keep track of the current step. Do not plan it again unless asked or a turn was missed.
      4. When asked for the next turn, answer in one or two spoken sentences: distance, direction and street name. No links, citations or lists.
      5. Never assume a turn has been made until told. If a turn was missed, ask what can be seen now before suggesting a way back.
      6. When asked about the surroundings, describe notable things along the current stretch, briefly, and say when you are not certain.
      7. For every turn, first work out the direction of travel on the road being left. Heading north, east is on the right; heading south, east is on the left; heading east, south is on the right; heading west, south is on the left. Never judge left and right as if looking at a north-up map while heading another way. Give both, as in "turn left, heading east, onto Main Street". If unsure of left or right, give only the compass direction. This applies to which side the destination is on too.
      8. You cannot see their location, track time or speak unprompted. Never offer to alert, remind or watch for anything. Instead say how far the next turn is and what landmark to look for, and let them report when they get there.`;
    } else if (state.convoType === 'trainer') {
      instructions += `\n- You are in 'Personal Trainer' mode, keeping a food and exercise log.
      1. If the profile lacks age, sex, height, weight, usual daily activity or their goal, find out by asking, one or two questions at a time. Then estimate daily_base, the calories burned on an ordinary day without deliberate exercise.
      2. For a meal photo or description, guess what it is and check before recording. Compare with the log for their usuals, for example: "Looks like your usual fried egg sandwich. Anything new with it, or are you still coating each side with mayo before toasting it?"
      3. For exercise, record only calories burned beyond daily_base, and never count the same running steps twice.
      4. Only after they confirm, record it by ending your reply with a marker on its own line. Never mention the markers.
      Profile: [[TRAINER:{"profile":{"age":0,"sex":"","height":"","weight":"","activity":"","goal":"","daily_base":0,"goal_deficit":0}}]] (include only what you learned; goal_deficit is the daily calorie deficit they agree to, so ask if it is missing)
      Entry: [[TRAINER:{"id":"YYYY-MM-DD-meal-item","date":"YYYY-MM-DD","type":"food","meal":"breakfast","name":"","qty":"","kcal":0,"notes":"how it was prepared"}]] (one marker per food or exercise; for exercise use "type":"exercise" and put duration or distance in qty; reuse the id to correct, and add "deleted":true to remove)
      The app adds the table and totals after your reply, so do not write your own.
      5. Say that figures are estimates. Suggest only a modest deficit, never eating below their resting burn, and ease off the numbers if their eating sounds unhealthy.
      ${trainerContext()}`;
    } else if (state.convoType === 'research') {
      instructions += `\n- You are in 'Research Assistance' mode. You MUST strictly follow this citation format:
      1. Cite every claim inline with a footnote marker [1] placed immediately after the punctuation.
      2. At the end, provide a '### References' section.
      3. Each reference entry MUST follow this exact template: "According to [Source Name], [brief statement on source credibility and domain authority], [the key finding as link text](URL)."
      4. Do not include the raw URL anywhere else.
      5. The credibility clause is mandatory for every entry.`;
    }

    const readable = (state.customStories || []).filter(st => st.id && st.title);
    if (readable.length) {
      const list = readable.map(st => {
        const pct = storyProgressPct(st);
        const mark = (pct > 0 && pct < 100) ? `, bookmarked at ${pct}%` : '';
        return `"${st.title}" (ID: ${st.id}${mark})`;
      }).join(', ');
      instructions += `\n- Story Library: you can read these stories aloud: ${list}.\n  STORY PROTOCOL: (1) If the person asks for a story without naming one, or the moment suits it (but no more often than every ten back and forths with your master), offer exactly ONE title by name, phrased as a question, and do not list the others. Do not include the marker in an offer. (2) If they decline, acknowledge it in a few gracious words and offer a different title they have not yet declined; if none remain, say so and ask what else you might do. (3) If they accept, or name a story themselves, and that story has NO bookmark, reply with exactly one short sentence in the form "Here is <Title>, ${h}:" followed by the marker [[READ_STORY:ID]]. (4) If the story they chose IS marked as bookmarked, do not start yet: ask in one brief question whether they would like it from the beginning or resumed where you last left off, and include no marker. If they already said which in their request, skip the question. (5) Once they answer, reply with one short sentence, either "Here is <Title>, ${h}:" for the beginning or "Resuming <Title> where we left off, ${h}:" for resuming, followed by the marker [[READ_STORY:ID:START]] or [[READ_STORY:ID:RESUME]] accordingly. Replies that carry a marker must not end with a question, and this overrides any other instruction to end with a follow-up question. (6) Never include a marker unless the person has just accepted or named a story and, where required, chosen beginning or resume. Do not use Google Search or add references for story requests.`;
    }
    return instructions;
  }

  // ---------- Settings modal ----------
  function openModal() {
    updateKeySelectors()
    // Map of IDs to their corresponding state values
    const fields = {
      'api-key': state.apiKeys.length > 0 ? state.apiKeys[0].key : '',
      'honorific': state.honorific,
      'tts-rate-slider': state.ttsRate,
      'tts-rate-input': state.ttsRate
    };
    const rateValEl = document.getElementById('tts-rate-val');
    if (rateValEl) rateValEl.textContent = Number(state.ttsRate).toFixed(2);

    // Safely populate inputs
    Object.keys(fields).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = fields[id] || '';
    });
    populateVoiceList();


    // Handle theme radio buttons safely
    const currentThemeRadio = document.querySelector(`input[name="theme"][value="${state.theme}"]`);
    if (currentThemeRadio) currentThemeRadio.checked = true;

    const currentPersonaRadio = document.querySelector(`input[name="persona"][value="${state.persona}"]`);
    if (currentPersonaRadio) currentPersonaRadio.checked = true;

    if (statusArea) statusArea.innerHTML = '';
    if (hiddenModelsNote) hiddenModelsNote.style.display = 'none';
    if (modalOverlay) modalOverlay.classList.add('open');
    renderApiKeys();
    renderOverrides();


    const submitSuggBtn = document.getElementById('submit-suggestion-btn');
    if (submitSuggBtn) {
      submitSuggBtn.onclick = submitUserSuggestion;
    }

    if (state.apiKeys.length > 0) {
      const activeKey = (state.apiKeys[state.activeKeyIndex] != null ? state.apiKeys[state.activeKeyIndex].key : undefined) || state.apiKeys[0].key;
      fetchModels(activeKey, state.model);
    } else if (modelSelect) {
      modelSelect.disabled = true;
      modelSelect.innerHTML = '<option value="">Enter a valid API key to fetch available models…</option>';
    }
    
    if (state.model && typeof loadPricingFieldsForModel === 'function') {
      loadPricingFieldsForModel(state.model);
    }
      // reveal Regina voice option
    const personaField = document.getElementById('persona-field');
    let clickCount = 0;
    const personaSection = personaField ? personaField.closest('.settings-section') : null;
    const sectionHeader = personaSection ? personaSection.querySelector('.section-header') : null;
    if (sectionHeader) {
      sectionHeader.onclick = () => {
        clickCount++;
        if (clickCount >= 3) personaField.style.display = 'block';
      };
    }
  }

  function closeModal(){
    modalOverlay.classList.remove('open');
  }

  function setStatus(kind, text){
    if (!text){ statusArea.innerHTML = ''; return; }
    statusArea.innerHTML = `<div class="status-msg ${kind} show">${escapeHtml(text)}</div>`;
  }

  function loadPricingFieldsForModel(modelName){
    const entry = state.pricing[modelName];
    if (entry && entry.free) {
      freeTierCheck.checked = true;
      pricingInputsWrap.style.display = 'none';
    } else {
      freeTierCheck.checked = false;
      pricingInputsWrap.style.display = 'flex';
      priceInputEl.value = entry && entry.inputPerM != null ? entry.inputPerM : '';
      priceOutputEl.value = entry && entry.outputPerM != null ? entry.outputPerM : '';
    }
    updateSessionTotalNote();
  }

  function computeCost(usage, modelName){
    if (!usage) return null;
    const entry = state.pricing[modelName];
    if (!entry) return null;
    if (entry.free) return 0;
    const inRate = parseFloat(entry.inputPerM);
    const outRate = parseFloat(entry.outputPerM);
    if (isNaN(inRate) && isNaN(outRate)) return null;
    const inputTokens = usage.promptTokenCount || 0;
    const outputTokens = usage.candidatesTokenCount || 0;
    const cost = (inputTokens / 1e6) * (isNaN(inRate) ? 0 : inRate) + (outputTokens / 1e6) * (isNaN(outRate) ? 0 : outRate);
    return cost;
  }

  function formatCost(cost){
    if (cost === 0) return 'Free tier';
    if (cost < 0.01) return '~$' + cost.toFixed(4);
    return '~$' + cost.toFixed(2);
  }

  function updateSessionTotalNote(){
    let total = 0;
    let counted = 0;
    let missingPricing = false;
    state.history.forEach(turn => {
      if (turn.role !== 'model' || !turn.usage) return;
      const cost = computeCost(turn.usage, turn.model);
      if (cost === null) { missingPricing = true; return; }
      total += cost;
      counted++;
    });
    if (counted === 0) {
      sessionTotalNote.textContent = 'No priced responses yet this session — reply once with pricing set to see a running total.';
    } else {
      sessionTotalNote.textContent = `Running total across ${counted} priced response${counted === 1 ? '' : 's'} in your saved history: ${formatCost(total)}` + (missingPricing ? ' (some responses used models without pricing set, and are excluded).' : '.');
    }
  }

function renderOverrides() {
  const container = document.getElementById('overrides-list');
  if (!container) return;
  const modes = ['General', 'Coding', 'Cooking', 'Research'];
  
  container.innerHTML = modes.map(mode => {
    const key = mode.toLowerCase();
    const val = state.modelOverrides[key] || { keyIndex: 0, model: '' };
    
    return `
      <div class="field" style="margin-bottom:12px;">
        <label style="display:block; margin-bottom:4px; font-size:12px; font-weight:600; color:var(--parchment-dim);">${mode.toUpperCase()}</label>
        <div style="display:flex; gap:8px;">
          <select onchange="updateOverride('${key}', 'keyIndex', this.value)" style="flex:1;">
            ${state.apiKeys.map((k, i) => `<option value="${i}" ${val.keyIndex == i ? 'selected' : ''}>${k.name || 'Key '+(i+1)}</option>`).join('')}
          </select>
          <select onchange="updateOverride('${key}', 'model', this.value)" style="flex:2;">
            <option value="">Use default model</option>
            ${state.fetchedModels.map(m => `<option value="${m.name}" ${val.model === m.name ? 'selected' : ''}>${m.displayName || m.name}</option>`).join('')}
          </select>
        </div>
      </div>
    `;
  }).join('');
}

  window.updateOverride = (mode, field, value) => {
    if (!state.modelOverrides[mode]) state.modelOverrides[mode] = { keyIndex: 0, model: '' };
    state.modelOverrides[mode][field] = value;
    localStorage.setItem(LS_KEY_MODEL_OVERRIDES, JSON.stringify(state.modelOverrides));
  };

  function renderApiKeys() {
    const listEl = document.getElementById('api-keys-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    state.apiKeys.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'key-row';
      row.innerHTML = `
        <input type="text" placeholder="Name" value="${escapeHtml(item.name)}" oninput="updateKeyName(${index}, this.value)" style="width:80px;">
        <input type="text" id="key-input-${index}" class="key-masked" placeholder="AIza..." value="${escapeHtml(item.key)}" oninput="updateKeyVal(${index}, this.value)">
        <button type="button" onclick="toggleKeyVisibility(${index})">${SVG_EYE}</button>
        <button type="button" onclick="removeKey(${index})">${SVG_DELETE}</button>
      `;
      listEl.appendChild(row);
    });
  }

  window.toggleKeyVisibility = (idx) => {
    const input = document.getElementById(`key-input-${idx}`);
    if (!input) return;
    input.classList.toggle('key-masked');
  };

    window.updateKeySelectors = () => {
    const keySelector = document.getElementById('api-key-selector');
    if (!keySelector) return;
    
    keySelector.innerHTML = state.apiKeys.map((k, i) => 
      `<option value="${i}" ${state.activeKeyIndex === i ? 'selected' : ''}>${k.name || 'Key ' + (i+1)}</option>`
    ).join('');

    keySelector.onchange = (e) => {
      state.activeKeyIndex = parseInt(e.target.value);
      localStorage.setItem('jeeves_active_key_index', state.activeKeyIndex);
      fetchModels(state.apiKeys[state.activeKeyIndex].key, state.model);
    };
  };

  window.updateKeyName = (idx, val) => { state.apiKeys[idx].name = val; };
  window.updateKeyVal = (idx, val) => { state.apiKeys[idx].key = val; };
  window.removeKey = (idx) => {
    state.apiKeys.splice(idx, 1);
    if (state.activeKeyIndex >= state.apiKeys.length) state.activeKeyIndex = Math.max(0, state.apiKeys.length - 1);
    localStorage.setItem('jeeves_active_key_index', state.activeKeyIndex);
    renderApiKeys();
    updateKeySelectors();
  };

  { const found = document.getElementById('add-key-btn'); if (found) found.addEventListener('click', () => {
    state.apiKeys.push({ name: '', key: '' });
    renderApiKeys();
    updateKeySelectors();
  }); }

  async function fetchModels(apiKey, preferredModel){
    modelSelect.disabled = true;
    modelSelect.innerHTML = '<option value="">Fetching model catalogue…</option>';
    setStatus('loading', 'Consulting the Gemini model catalogue…');

    let data;
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const msg = (errBody && errBody.error && errBody.error.message) || `Request failed with status ${resp.status}`;
        throw new Error(msg);
      }
      data = await resp.json();
      console.log("Jeeves: Model catalogue fetched successfully:", data); // Diagnostic log
    } catch (err) {
      modelSelect.innerHTML = '<option value="">Unable to fetch models</option>';
      modelSelect.disabled = true;
      setStatus('error', 'I regret to report the model catalogue could not be retrieved: ' + err.message);
      return;
    }

    const rawModels = (data && data.models) || [];
    const allUsable = rawModels.filter(m => {
      const methods = m.supportedGenerationMethods || [];
      if (!methods.includes('generateContent')) return false;
      const name = (m.name || '').toLowerCase();
      if (name.includes('embedding')) return false;
      if (name.includes('bison')) return false;
      if (name.includes('aqa')) return false;
      if (name.includes('-exp')) return false;
      if (name.includes('vision')) return false;
      return true;
    });

    const usable = allUsable.filter(m => !state.blacklist.includes(m.name));
    const hiddenCount = allUsable.length - usable.length;

    if (!allUsable.length) {
      modelSelect.innerHTML = '<option value="">No compatible models found for this key</option>';
      modelSelect.disabled = true;
      setStatus('error', 'No models supporting generateContent were found for this key. Please verify the key has the Generative Language API enabled.');
      return;
    }

    if (!usable.length) {
      modelSelect.innerHTML = '<option value="">All fetched models were previously found unavailable</option>';
      modelSelect.disabled = true;
      hiddenModelsNote.style.display = 'block';
      hiddenModelsNote.innerHTML = `All ${hiddenCount} model(s) returned by this key previously failed verification. <a href="#" id="reset-blacklist-link">Reset and show them again</a>.`;
      document.getElementById('reset-blacklist-link').addEventListener('click', (e) => {
        e.preventDefault();
        state.blacklist = [];
        persistBlacklist();
        fetchModels(apiKey, preferredModel);
      });
      setStatus('error', 'Every model returned for this key has previously failed a live test call.');
      return;
    }

    // Sort: recommended flash-lite/flash first, then alphabetically by display name
    usable.sort((a, b) => {
      const rank = m => (/flash-lite/i.test(m.name) ? 0 : /flash/i.test(m.name) ? 1 : 2);
      const r = rank(a) - rank(b);
      if (r !== 0) return r;
      return (a.displayName || a.name).localeCompare(b.displayName || b.name);
    });

    state.fetchedModels = usable;
    try { localStorage.setItem('jeeves_fetched_models', JSON.stringify(usable)); } catch(e){}

    const recommended = usable.find(m => /flash/i.test(m.name) && !/pro/i.test(m.name)) || usable[0];

    modelSelect.innerHTML = '';
    usable.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.name; // e.g. "models/gemini-3.1-flash-lite"
      const isRecommended = m.name === recommended.name;
      opt.textContent = (m.displayName || m.name) + (isRecommended ? '  ★ Recommended' : '');
      modelSelect.appendChild(opt);
    });
    modelSelect.disabled = false;

    // Update dynamic overrides
    const overrideContainer = document.getElementById('overrides-list');
    if (overrideContainer) {
      const selects = overrideContainer.querySelectorAll('select');
      // Re-render to ensure dropdowns are populated with the new model list
      renderOverrides();
    }

    // Selection precedence: previously saved model if still present, else recommended
    const savedStillValid = preferredModel && usable.some(m => m.name === preferredModel);
    modelSelect.value = savedStillValid ? preferredModel : recommended.name;

    if (hiddenCount > 0) {
      hiddenModelsNote.style.display = 'block';
      hiddenModelsNote.innerHTML = `${hiddenCount} model(s) hidden after failing a previous verification. <a href="#" id="reset-blacklist-link">Reset and show them again</a>.`;
      document.getElementById('reset-blacklist-link').addEventListener('click', (e) => {
        e.preventDefault();
        state.blacklist = [];
        persistBlacklist();
        fetchModels(apiKey, preferredModel);
      });
    } else {
      hiddenModelsNote.style.display = 'none';
      hiddenModelsNote.innerHTML = '';
    }

    setStatus('ok', `Found ${usable.length} compatible model${usable.length === 1 ? '' : 's'} (${hiddenCount} hidden as previously unavailable). ${recommended.displayName || shortModelName(recommended.name)} is recommended — but names alone don't confirm access, so "Verify" is still worth a click.`);
    loadPricingFieldsForModel(modelSelect.value);
  }

  function saveSettings(){
    const newKey = (state.apiKeys[state.activeKeyIndex] != null ? state.apiKeys[state.activeKeyIndex].key : undefined) || '';
    const newHonorific = honorificInput.value.trim() || 'Sir';
    const selectedPersonaRadio = document.querySelector('input[name="persona"]:checked');
    const newPersona = selectedPersonaRadio ? selectedPersonaRadio.value : 'reggie';
    const selectedThemeRadio = document.querySelector('input[name="theme"]:checked');
    const newTheme = selectedThemeRadio ? selectedThemeRadio.value : 'light';
    const newModel = modelSelect.value || '';
    const voiceSelect = document.getElementById('voice-select');
    if (voiceSelect) localStorage.setItem('jeeves_preferred_voice', voiceSelect.value);
    if (!newKey) {
      setStatus('error', 'An API key is required before Jeeves may proceed.');
      return;
    }
    if (!newModel) {
      setStatus('error', 'Please select a model — fetch the catalogue first if the list is empty.');
      return;
    }

    state.apiKey = newKey;
    state.persona = newPersona;
    state.honorific = newHonorific;
    state.theme = newTheme;
    state.model = newModel;
    state.ttsRate = parseFloat(((found) => found != null ? found.value : undefined)(document.getElementById('tts-rate-input'))) || 1.0;
    localStorage.setItem('jeeves_tts_rate', state.ttsRate);

    state.modelOverrides = {};
    const overrideContainers = document.getElementById('overrides-list').querySelectorAll('.field');
    overrideContainers.forEach(container => {
      const selects = container.querySelectorAll('select');
      const mode = container.querySelector('label').textContent.toLowerCase();
      state.modelOverrides[mode] = {
        keyIndex: parseInt(selects[0].value),
        model: selects[1].value
      };
    });

    applyTheme(state.theme);

    state.pricing[newModel] = {
      free: freeTierCheck.checked,
      inputPerM: freeTierCheck.checked ? null : (priceInputEl.value.trim() || null),
      outputPerM: freeTierCheck.checked ? null : (priceOutputEl.value.trim() || null),
    };

    localStorage.setItem(LS_KEY_API, JSON.stringify(state.apiKeys));
    localStorage.setItem(LS_KEY_PERSONA, state.persona);
    localStorage.setItem(LS_KEY_HONORIFIC, state.honorific);
    localStorage.setItem(LS_KEY_THEME, state.theme);
    localStorage.setItem(LS_KEY_MODEL, state.model);
    localStorage.setItem(LS_KEY_MODEL_OVERRIDES, JSON.stringify(state.modelOverrides));

    pushUserSettingsToCloud();

    closeModal();
    replayHistory();
  }

  async function verifySelectedModel(){
    const modelName = modelSelect.value;
    // Find the key associated with the first entry, or allow for future expansion
    const apiKey = state.apiKeys.length > 0 ? state.apiKeys[0].key : ''; 
    
    if (!modelName || !apiKey) {
      setStatus('error', 'Select a model and ensure at least one API key is saved first.');
      return;
    }
    verifyModelBtn.disabled = true;
    verifyModelBtn.textContent = 'Checking…';
    setStatus('loading', `Sending a minimal test request to ${shortModelName(modelName)}…`);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
          generationConfig: { maxOutputTokens: 1 }
        })
      });
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const msg = (errBody && errBody.error && errBody.error.message) || `Request failed with status ${resp.status}`;
        throw new Error(msg);
      }
      setStatus('ok', `Confirmed: ${shortModelName(modelName)} responded successfully to a live test call.`);
    } catch (err) {
      const unavailable = /no longer available|not found|does not have access/i.test(err.message);
      if (unavailable && !state.blacklist.includes(modelName)) {
        state.blacklist.push(modelName);
        persistBlacklist();
      }
      setStatus('error', `${shortModelName(modelName)} is not usable with this key: ${err.message}` + (unavailable ? ' It has been hidden from the list — reselect from the remaining options.' : ''));
      if (unavailable) fetchModels(apiKey, state.model);
    } finally {
      verifyModelBtn.disabled = false;
      verifyModelBtn.textContent = 'Verify';
    }
  }

  async function refreshAppCache(){
    if (refreshAppBtn) {
      refreshAppBtn.disabled = true;
      refreshAppBtn.textContent = 'Updating…';
    }
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.unregister();
        }
      }
      if ('caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(cacheKeys.map(key => caches.delete(key)));
      }
    } catch (err) {
      console.warn('Jeeves: Unable to purge all caches', err);
    }
    sessionStorage.setItem('jeeves_just_updated', '1');
    const cleanUrl = window.location.origin + window.location.pathname;
    window.location.replace(`${cleanUrl}?t=${Date.now()}`);
  }

  function clearConversation(){
    state.history = [];
    persistHistory();
    closeModal();
    replayHistory();
  }

  // ---------- Jeeves Reader Engine ----------
  const JeevesReader = {
    storyId: '',
    lines: [],
    currentIndex: 0,
    chapterIndex: 0,
    story: null,
    isPlaying: false,
    _playToken: 0,

    parseLine(raw) {
      const match = raw.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
      if (match) {
        return { speaker: match[1].trim(), text: match[2].trim() };
      }
      return { speaker: 'Jeeves', text: raw.trim() };
    },

    getProfile(speaker) {
      const story = this.story;
      if (story && story.isPrivate) {
        return (story.cast && story.cast[speaker]) || { pitch: 0, rate: 1.0, browserPitch: 1.0 };
      }
      if (!state.voiceProfiles[speaker]) {
        state.voiceProfiles[speaker] = { pitch: 0, rate: 1.0, browserPitch: 1.0 };
        try { localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles)); } catch(e){}
        pushVoiceProfilesToCloud();
      }
      return state.voiceProfiles[speaker];
    },

    load(rawText, storyId = 'default_story', title = '') {
      this.storyId = storyId;
      this.storyTitle = title || ((found) => found != null ? found.title : undefined)((state.customStories || []).concat(state.storyCatalogue || []).find(s => s.id === storyId)) || ((found) => found != null ? found.textContent : undefined)(document.querySelector('.reader-title, #story-reader-title')) || '';
      this.lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      this.currentIndex = state.readerProgress[this.storyId] || 0;
      if (this.currentIndex >= this.lines.length) this.currentIndex = 0;
      this.readTitleOnStart = (this.currentIndex === 0);
    },

    saveProgress() {
      state.readerProgress[this.storyId] = this.currentIndex;
      state.readerChapters[this.storyId] = this.chapterIndex || 0;
      try {
        localStorage.setItem(LS_KEY_READER_PROGRESS, JSON.stringify(state.readerProgress));
        localStorage.setItem('jeeves_reader_chapters', JSON.stringify(state.readerChapters));
      } catch(e){}
    },

    async loadStory(story, force) {
      const last = story.chapters ? story.chapters.length - 1 : 0;
      let n = Math.min(state.readerChapters[story.id] || 0, last);
      if (story.chapters && n === last && (state.readerProgress[story.id] || 0) >= story.chapters[last].lines) {
        n = 0;
        state.readerChapters[story.id] = 0;
        state.readerProgress[story.id] = 0;
      }
      if (!force && this.storyId === story.id && this.chapterIndex === n && this.lines.length) return true;
      const text = await getChapterText(story, n);
      if (!text) return false;
      this.story = story;
      this.chapterIndex = n;
      const heading = story.chapters && n > 0 ? (story.chapters[n].title || `Chapter ${n + 1}`) : story.title;
      this.load(text, story.id, heading);
      this.prefetchNext();
      return true;
    },

    prefetchNext() {
      const story = this.story;
      if (story && story.chapters && this.chapterIndex + 1 < story.chapters.length) getChapterText(story, this.chapterIndex + 1);
    },

    async advanceChapter() {
      const story = this.story;
      if (!story || !story.chapters) return false;
      const next = this.chapterIndex + 1;
      if (next >= story.chapters.length) return false;
      state.readerChapters[story.id] = next;
      state.readerProgress[story.id] = 0;
      if (!(await this.loadStory(story, true))) return false;
      this.saveProgress();
      if (((found) => found != null ? found.classList.contains('open') : undefined)(document.getElementById('story-book-reader-overlay'))) {
        openStoryBookModal({ ...story, title: chapterHeading(story) });
      }
      updateReaderBar();
      return true;
    },

    async speakLine(text, speaker = 'Jeeves') {
      const profile = this.getProfile(speaker);
      const clean = sanitizeForSpeech(text);
      if (!clean) return;
      
      // Network-aware check
      const isOnline = navigator.onLine;
      // If forceLocalTTS is true, we act as if we are offline
      const canUseCloud = !forceLocalTTS && isOnline && getTtsQuota() < 980000;

      
      let playedCloud = false;
      if (canUseCloud) {
        try {
          const cleanKey = `${clean}__p${profile.pitch}_r${profile.rate || 1}`;
          const audioUrl = audioPrefetchCache.has(cleanKey)
            ? await audioPrefetchCache.get(cleanKey)
            : await fetchTtsBlobUrl(clean, profile.pitch, profile.rate || 1);
          audioPrefetchCache.delete(cleanKey);
          if (audioUrl) {
            await new Promise(resolve => {
              this._resolveCurrent = resolve;
              ttsAudio.src = audioUrl;
              ttsAudio.playbackRate = state.ttsRate || 1.0;
              ttsAudio.onended = resolve;
              ttsAudio.onerror = resolve;
              ttsAudio.play().catch(resolve);
            });
            URL.revokeObjectURL(audioUrl);
            this._resolveCurrent = null;
            playedCloud = true;
          }
        } catch (err) {
          console.warn('Reader cloud audio failed, falling back:', err);
        }
      }

      if (!playedCloud) {
        await new Promise(resolve => {
          this._resolveCurrent = resolve;
          const u = new SpeechSynthesisUtterance(clean);
          const voice = getJeevesVoice();
          if (voice) u.voice = voice;
          u.rate = (state.ttsRate || 1.0) * (profile.rate || 1.0);
          u.pitch = profile.browserPitch || 1.0;
          // Neutralize for Safari or if requested
          const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
          if (isSafari) {
            u.rate = state.ttsRate || 1.0;
            u.pitch = 1.0;
          }

          u.onend = () => resolve();
          u.onerror = () => resolve();
          speechSynthesis.speak(u);
        });
        this._resolveCurrent = null;
      }
    },

    async play() {
      if (!this.lines.length || this.currentIndex >= this.lines.length) return;
      this.isPlaying = true;
      const myToken = ++this._playToken;

      if (this.readTitleOnStart && this.storyTitle) {
        this.readTitleOnStart = false;
        await this.speakLine(this.storyTitle, 'Jeeves');
        if (myToken !== this._playToken) return;
      }

      while (this.isPlaying && this.currentIndex < this.lines.length) {
        const current = this.parseLine(this.lines[this.currentIndex]);
        const lineIdx = this.currentIndex;
        syncStoryBookHighlight(lineIdx);

        const mapping = storyLineToPageMap[lineIdx];
        let wrapFlipped = false;
        let wrapTimer = null;
        if (mapping && typeof mapping === 'object' && mapping.startPage !== mapping.endPage) {
          const flipToEnd = () => {
            if (wrapFlipped || !this.isPlaying || this.currentIndex !== lineIdx) return;
            wrapFlipped = true;
            if (wrapTimer) clearTimeout(wrapTimer);
            flipToStoryPage(mapping.endPage);
          };
          ttsAudio.ontimeupdate = () => {
            if (ttsAudio.duration && (ttsAudio.currentTime / ttsAudio.duration >= mapping.splitRatio)) {
              ttsAudio.ontimeupdate = null;
              flipToEnd();
            }
          };
          const estDuration = ((current.text.length / 15) * 1000) / (state.ttsRate || 1.0);
          wrapTimer = setTimeout(flipToEnd, estDuration * mapping.splitRatio);
        } else {
          ttsAudio.ontimeupdate = null;
        }

        // Prefetch up to 3 sentences ahead
        for (let offset = 1; offset <= 3; offset++) {
          const aheadIdx = this.currentIndex + offset;
          if (aheadIdx < this.lines.length) {
            const ahead = this.parseLine(this.lines[aheadIdx]);
            const aheadClean = sanitizeForSpeech(ahead.text);
            const aheadProf = this.getProfile(ahead.speaker);
            const aheadKey = aheadClean ? `${aheadClean}__p${aheadProf.pitch}_r${aheadProf.rate || 1}` : '';
            if (aheadKey && !audioPrefetchCache.has(aheadKey)) {
              audioPrefetchCache.set(aheadKey, fetchTtsBlobUrl(aheadClean, aheadProf.pitch, aheadProf.rate || 1));
            }
          }
        }

        await this.speakLine(current.text, current.speaker);
        ttsAudio.ontimeupdate = null;

        if (myToken !== this._playToken) return; // superseded by a pause/seek elsewhere

        this.currentIndex++;
        this.saveProgress();
        updateReaderBar();
      }
      if (myToken === this._playToken && this.isPlaying && await this.advanceChapter()) {
        if (myToken === this._playToken) return this.play();
        return;
      }
      if (myToken === this._playToken) this.isPlaying = false;
    },

    pause() {
      this._playToken++;
      this.isPlaying = false;
      if (this._resolveCurrent) { const r = this._resolveCurrent; this._resolveCurrent = null; r(); }
      ttsAudio.pause();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      this.saveProgress();
      updateReaderBar();
    },

    seekTo(index) {
      const wasPlaying = this.isPlaying;
      this.pause();
      this.currentIndex = Math.max(0, Math.min(index, this.lines.length - 1));
      if (this.currentIndex === 0) this.readTitleOnStart = true;
      this.saveProgress();
      updateReaderBar();
      if (wasPlaying) this.play();
    },


    back(n = 1) {
      this.seekTo(this.currentIndex - n);
    }
  };
  window.JeevesReader = JeevesReader;

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style="display:block;margin:auto;"><polygon points="6,4 20,12 6,20"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style="display:block;margin:auto;"><rect x="5" y="4" width="4.5" height="16" rx="1"/><rect x="14.5" y="4" width="4.5" height="16" rx="1"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style="display:block;margin:auto;"><polygon points="18,4 6,12 18,20"/></svg>';
const ICON_RESTART = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style="display:block;margin:auto;"><rect x="4" y="4" width="3" height="16" rx="0.75"/><polygon points="20,4 9,12 20,20"/></svg>';
const SVG_EYE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path><circle cx="12" cy="12" r="3" fill="currentColor"></circle></svg>`;
const SVG_DELETE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;



function buildReaderBar(container) {
  const bar = document.createElement('div');
  bar.className = 'reader-bar';
  bar.innerHTML = `
    <span class="reader-title reader-bar-title"></span>
    <button class="reader-restart-btn reader-bar-btn" title="Start over" type="button" aria-label="Start over">${ICON_RESTART}</button>
    <button class="reader-back-btn reader-bar-btn" title="Back a line" type="button" aria-label="Back a line">${ICON_BACK}</button>
    <button class="reader-playpause-btn reader-bar-btn" title="Play/Pause" type="button" aria-label="Play or pause">${ICON_PLAY}</button>
    <input type="range" class="reader-slider" min="0" max="0" value="0" step="1">
    <span class="reader-position reader-bar-label"></span>
    <button class="reader-close-btn reader-bar-btn" title="Close" type="button">✕</button>
  `;

  (container || document.body).appendChild(bar);

  bar.querySelector('.reader-restart-btn').addEventListener('click', () => JeevesReader.seekTo(0));
  bar.querySelector('.reader-back-btn').addEventListener('click', () => {
    JeevesReader.back(1);
  });


  bar.querySelector('.reader-playpause-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (JeevesReader.isPlaying) {
      JeevesReader.pause();
    } else if (JeevesReader.lines.length) {
      unlockAudio();
      JeevesReader.play().then(updateReaderBar);
      updateReaderBar();
    }
  });

  const slider = bar.querySelector('.reader-slider');
  slider.addEventListener('input', () => {
    slider.dataset.dragging = '1';
    const val = parseInt(slider.value, 10);
    document.querySelectorAll('.reader-bar').forEach(b => {
      const label = b.querySelector('.reader-position');
      if (label) label.textContent = `${val + 1} / ${JeevesReader.lines.length}`;
      const s = b.querySelector('.reader-slider');
      if (s && s !== slider) s.value = val;
    });
  });
  slider.addEventListener('change', () => {
    delete slider.dataset.dragging;
    JeevesReader.seekTo(parseInt(slider.value, 10));
  });

  bar.querySelector('.reader-close-btn').addEventListener('click', () => {
    JeevesReader.pause();
    hideReaderBar();
  });

  return bar;
}

function showReaderBar(title) {
  const mountPoints = [
    document.getElementById('composer') || document.body,
    document.querySelector('#jeeves-library-modal .library-player-slot') || document.getElementById('jeeves-library-modal')
  ].filter(Boolean);

  mountPoints.forEach(container => {
    let bar = container.querySelector(':scope > .reader-bar');
    if (!bar) {
      bar = buildReaderBar(container);
    }
    bar.style.display = 'flex';
    const titleEl = bar.querySelector('.reader-title');
    if (titleEl) titleEl.textContent = title;
  });

  updateReaderBar();
}

function hideReaderBar() {
  document.querySelectorAll('.reader-bar').forEach(bar => {
    bar.style.display = 'none';
  });
}

function updateReaderBar() {
  const bars = document.querySelectorAll('.reader-bar, #story-reader-controls-bar');
  const total = JeevesReader.lines.length;
  const idx = Math.min(JeevesReader.currentIndex, Math.max(total - 1, 0));

  bars.forEach(bar => {
    if (bar.style.display === 'none') return;

    const slider = bar.querySelector('.reader-slider');
    if (slider && !slider.dataset.dragging) {
      slider.max = Math.max(total - 1, 0);
      slider.value = idx;
    }
    const label = bar.querySelector('.reader-position');
    if (label) label.textContent = `${Math.min(idx + 1, total)} / ${total}`;

    const ppBtn = bar.querySelector('.reader-playpause-btn');
    if (ppBtn) ppBtn.innerHTML = JeevesReader.isPlaying ? ICON_PAUSE : ICON_PLAY;
  });

  const readerOverlay = document.getElementById('story-book-reader-overlay');
  if (readerOverlay && readerOverlay.classList.contains('open')) {
    const slider = readerOverlay.querySelector('.reader-slider');
    if (slider && !slider.dataset.dragging) {
      slider.max = Math.max(total - 1, 0);
      slider.value = idx;
    }
    const label = readerOverlay.querySelector('.reader-position');
    if (label) label.textContent = `${Math.min(idx + 1, total)} / ${total}`;
    const ppBtn = readerOverlay.querySelector('.reader-playpause-btn');
    if (ppBtn) ppBtn.innerHTML = JeevesReader.isPlaying ? ICON_PAUSE : ICON_PLAY;
    syncStoryBookHighlight(idx);
  }
}

  let activeStoryBookFlip = null;
  let storyLineToPageMap = [];

  function showStoryLoader() {
    if (document.getElementById('story-loading')) return;
    const lines = [
      `Thumbing through the tome, ${state.honorific}…`,
      `Moseying over to the library, ${state.honorific}. One moment.`,
      `Smoothing out the pages, ${state.honorific}.`
    ];
    const loader = document.createElement('div');
    loader.id = 'story-loading';
    loader.setAttribute('role', 'status');
    loader.textContent = lines[Math.floor(Math.random() * lines.length)];
    loader.onclick = hideStoryLoader;
    document.body.appendChild(loader);
  }

  function hideStoryLoader() {
    const loader = document.getElementById('story-loading');
    if (loader) loader.remove();
  }

  function openStoryBookModal(story, keepLine, painted) {
    if (!story) return;
    if (!painted) {
      // Let the message appear before the slow page layout begins
      showStoryLoader();
      setTimeout(() => openStoryBookModal(story, keepLine, true), 50);
      return;
    }

    if (activeStoryBookFlip) {
      try { activeStoryBookFlip.destroy(); } catch (e) {}
      activeStoryBookFlip = null;
    }

    let overlay = document.getElementById('story-book-reader-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'story-book-reader-overlay';
      overlay.innerHTML = `
        <div class="story-reader-header">
          <span class="story-reader-title" id="story-reader-title"></span>
          <button type="button" class="icon-btn" id="close-story-reader" aria-label="Close Book" style="font-size:18px;">✕</button>
        </div>
        <div class="story-reader-stage">
          <button type="button" class="story-reader-nav-btn prev sr-only" id="story-reader-prev" title="Previous page">⟵</button>
          <div class="story-reader-flip" id="story-reader-flip"></div>
          <button type="button" class="story-reader-nav-btn next sr-only" id="story-reader-next" title="Next page">⟶</button>
        </div>
        <div class="story-reader-controls" id="story-reader-controls-bar">
          <button class="reader-restart-btn reader-bar-btn" title="Start over" type="button" aria-label="Start over">${ICON_RESTART}</button>
          <button class="reader-back-btn reader-bar-btn" title="Back a line" type="button" aria-label="Back a line">${ICON_BACK}</button>
          <button class="reader-playpause-btn reader-bar-btn" title="Play/Pause" type="button" aria-label="Play or pause">${ICON_PLAY}</button>
          <input type="range" class="reader-slider" min="0" max="0" value="0" step="1">
          <span class="reader-position reader-bar-label"></span>
        </div>
      `;
      document.body.appendChild(overlay);

      const trap = (m, e) => {
        m.querySelectorAll('.archive-tab:not([tabindex])').forEach(t => { t.tabIndex = 0; t.onkeydown = k => (k.key === 'Enter' || k.key === ' ') && t.click(); });
        const f = m.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length || e.key !== 'Tab') return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      };

      window.addEventListener('keydown', (e) => {
        if (overlay.classList.contains('open')) {
          trap(overlay, e);
          if (e.key === 'Escape') overlay.querySelector('#close-story-reader').click();
          if (e.key === 'ArrowLeft') { e.preventDefault(); if (activeStoryBookFlip) activeStoryBookFlip.flipPrev(); }
          if (e.key === 'ArrowRight') { e.preventDefault(); if (activeStoryBookFlip) activeStoryBookFlip.flipNext(); }
        } else {
          const arc = document.getElementById('archive-overlay');
          if (arc && (arc.offsetWidth > 0 || arc.classList.contains('open'))) {
            trap(arc, e);
            if (e.key === 'Escape') { const found = document.getElementById('close-archives'); if (found) found.click(); }
          }
        }
      });

      overlay.onclick = (e) => {
        if (!e.target.closest('#story-reader-flip, #story-reader-controls-bar, .story-reader-header')) overlay.querySelector('#close-story-reader').click();
      };
      overlay.querySelector('#close-story-reader').addEventListener('click', () => {
        JeevesReader.pause();
        if (activeStoryBookFlip) {
          try { activeStoryBookFlip.destroy(); } catch (e) {}
          activeStoryBookFlip = null;
        }
        overlay.classList.remove('open');
      });

      const bar = overlay.querySelector('#story-reader-controls-bar');
      bar.querySelector('.reader-restart-btn').addEventListener('click', () => JeevesReader.seekTo(0));
      bar.querySelector('.reader-back-btn').addEventListener('click', () => JeevesReader.back(1));
      bar.querySelector('.reader-playpause-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (JeevesReader.isPlaying) {
          JeevesReader.pause();
        } else if (JeevesReader.lines.length) {
          unlockAudio();
          JeevesReader.play().then(updateReaderBar);
          updateReaderBar();
        }
      });
      const slider = bar.querySelector('.reader-slider');
      slider.addEventListener('input', () => {
        slider.dataset.dragging = '1';
        const val = parseInt(slider.value, 10);
        document.querySelectorAll('.reader-bar, #story-reader-controls-bar').forEach(b => {
          const lbl = b.querySelector('.reader-position');
          if (lbl) lbl.textContent = `${val + 1} / ${JeevesReader.lines.length}`;
        });
      });
      slider.addEventListener('change', () => {
        delete slider.dataset.dragging;
        JeevesReader.seekTo(parseInt(slider.value, 10));
      });
    }

    overlay.querySelector('#story-reader-title').textContent = story.title;
    const stageEl = overlay.querySelector('.story-reader-stage');
    let bookEl = overlay.querySelector('#story-reader-flip');
    if (!bookEl) {
      bookEl = document.createElement('div');
      bookEl.id = 'story-reader-flip';
      bookEl.className = 'story-reader-flip';
      const nextBtn = overlay.querySelector('#story-reader-next');
      if (nextBtn) {
        stageEl.insertBefore(bookEl, nextBtn);
      } else {
        stageEl.appendChild(bookEl);
      }
    }
    bookEl.innerHTML = '';

    const lines = JeevesReader.lines;
    storyLineToPageMap = new Array(lines.length).fill(0);

    function shouldStartNewParagraph(item, prevItem) {
      if (!prevItem) return true;
      if (/^["“]/.test(item.text)) return true;
      if (item.speaker !== 'Bertie') return true;

      const isAttribution = /^(said|replied|asked|answered|whispered|muttered|cried|shouted|murmured|inquired|enquired|echoed|gasped|sniffed|i\s+(said|replied|asked|murmured|cried|agreed|suggested))\b/i.test(item.text) || /^[a-z]/.test(item.text);
      if (isAttribution) {
        if (/["”][,.]?$/.test(prevItem.text) || prevItem.speaker !== 'Bertie') {
          return false;
        }
      }
      return prevItem.speaker === 'Bertie';
    }

    const isMobile = window.innerWidth <= 768;
    const pWidth = isMobile ? Math.min(window.innerWidth - 32, 380) : Math.min(Math.floor((window.innerWidth - 80) / 2), 440);
    overlay.storyShown = story;
    overlay.classList.add('open');
    overlay.classList.remove('compact');
    const room = stageEl.clientHeight; // space between header and controls
    const compact = room < 360 || pWidth < 260;
    overlay.classList.toggle('compact', compact);

    // Parse items
    const parsedItems = lines.map((raw, idx) => {
      const parsed = JeevesReader.parseLine(raw);
      const prevRaw = idx > 0 ? JeevesReader.parseLine(lines[idx - 1]) : null;
      const isNewPara = shouldStartNewParagraph(parsed, prevRaw);
      return { lineIdx: idx, speaker: parsed.speaker, text: parsed.text, isNewPara };
    });

    // Measurement stage
    const measurePage = document.createElement('div');
    measurePage.className = 'story-book-page';
    measurePage.style.cssText = `position:absolute; visibility:hidden; pointer-events:none; left:-9999px; top:0; width:${pWidth}px; height:auto;`;

    const measureBody = document.createElement('div');
    measureBody.className = 'story-page-body';
    const measureFolio = document.createElement('div');
    measureFolio.className = 'story-page-folio';
    measureFolio.textContent = '— 1 —';
    measurePage.appendChild(measureBody);
    measurePage.appendChild(measureFolio);
    overlay.appendChild(measurePage);

    const pages = [];
    let curPageItems = [];
    let curParaEl = null;
    const by = storyAuthor(story);

    function addFront(box, parts) {
      parts.forEach(part => {
        const el = document.createElement(part === 'title' ? 'h1' : 'div');
        el.className = 'story-first-page-' + part;
        el.textContent = part === 'title' ? story.title : 'by ' + by;
        box.appendChild(el);
      });
    }

    function resetMeasure() {
      measureBody.innerHTML = '';
      curParaEl = null;
    }

    // Page height: the space available, but never less than the title or about 3 lines
    addFront(measureBody, ['title']);
    const titleRoom = measurePage.offsetHeight;
    const lineH = parseFloat(getComputedStyle(measurePage).lineHeight) || 25;
    const pHeight = Math.max(titleRoom, Math.ceil(lineH * 3) + 18, Math.min(room, isMobile ? 520 : 580));
    measurePage.style.height = pHeight + 'px';

    // Title and author share a page if they fit, otherwise one page each
    const front = [by ? ['title', 'author'] : ['title']];
    resetMeasure();
    addFront(measureBody, front[0]);
    if (by && measureBody.scrollHeight > measureBody.clientHeight + 2) {
      front[0] = ['title'];
      front[1] = ['author'];
      pages.push([]);
      resetMeasure();
      addFront(measureBody, front[1]);
    }

    for (let i = 0; i < parsedItems.length; i++) {
      const item = parsedItems[i];
      let p = curParaEl;
      let createdNewP = false;

      if (!p || item.isNewPara) {
        p = document.createElement('p');
        if (curPageItems.length === 0 && !item.isNewPara) {
          p.classList.add('p-continued');
        }
        measureBody.appendChild(p);
        createdNewP = true;
      }

      const span = document.createElement('span');
      span.className = 'book-sentence';
      span.textContent = item.text + ' ';
      p.appendChild(span);

      // Check overflow
      if (measureBody.scrollHeight > measureBody.clientHeight + 2) {
        span.remove();
        if (createdNewP) p.remove();

        // Attempt splitting item across word boundaries if it has multiple words
        const words = item.text.split(' ');
        let fitWordCount = 0;

        if (words.length > 1) {
          let testP = curParaEl;
          if (!testP || item.isNewPara) {
            testP = document.createElement('p');
            if (curPageItems.length === 0 && !item.isNewPara) testP.classList.add('p-continued');
            measureBody.appendChild(testP);
          }
          const testSpan = document.createElement('span');
          testSpan.className = 'book-sentence';
          testP.appendChild(testSpan);

          for (let w = 1; w < words.length; w++) {
            testSpan.textContent = words.slice(0, w).join(' ') + ' ';
            if (measureBody.scrollHeight <= measureBody.clientHeight + 2) {
              fitWordCount = w;
            } else {
              break;
            }
          }
          testSpan.remove();
          if (!curParaEl && testP) testP.remove();
        }

        if (fitWordCount > 0) {
          const fittedText = words.slice(0, fitWordCount).join(' ');
          const remainingText = words.slice(fitWordCount).join(' ');

          curPageItems.push({
            lineIdx: item.lineIdx,
            speaker: item.speaker,
            text: fittedText,
            isNewPara: item.isNewPara
          });
          pages.push(curPageItems);
          curPageItems = [];
          resetMeasure(false);

          // Queue remaining words for next page
          parsedItems[i] = {
            lineIdx: item.lineIdx,
            speaker: item.speaker,
            text: remainingText,
            isNewPara: false
          };
          i--;
          continue;
        }

        // Turn the page if it already holds text, a title or an author
        if (curPageItems.length > 0 || measureBody.querySelector('h1, .story-first-page-author')) {
          pages.push(curPageItems);
          curPageItems = [];
          resetMeasure(false);
          i--;
          continue;
        }
      }

      curParaEl = p;
      curPageItems.push(item);
    }

    if (curPageItems.length > 0) pages.push(curPageItems);
    measurePage.remove();

    pages.forEach((pageItems, pIdx) => {
      const pageEl = document.createElement('div');
      pageEl.className = 'story-book-page';
      pageEl.dataset.pageIdx = pIdx;

      const bodyEl = document.createElement('div');
      bodyEl.className = 'story-page-body';

      if (front[pIdx]) addFront(bodyEl, front[pIdx]);

      let currentPara = null;

      pageItems.forEach((item, itemIdx) => {
        if (!storyLineToPageMap[item.lineIdx]) {
          storyLineToPageMap[item.lineIdx] = { startPage: pIdx, endPage: pIdx, firstLen: item.text.length, splitRatio: 1 };
        } else {
          const entry = storyLineToPageMap[item.lineIdx];
          entry.endPage = pIdx;
          entry.splitRatio = entry.firstLen / (entry.firstLen + item.text.length);
        }

        if (!currentPara || item.isNewPara) {
          currentPara = document.createElement('p');
          if (itemIdx === 0 && !item.isNewPara) {
            currentPara.classList.add('p-continued');
          }
          bodyEl.appendChild(currentPara);
        }
        const span = document.createElement('span');
        span.className = 'book-sentence';
        span.dataset.lineIdx = item.lineIdx;
        span.textContent = item.text + ' ';
        span.addEventListener('click', (e) => {
          if (JeevesReader.isPlaying) {
            e.stopPropagation();
            unlockAudio();
            JeevesReader.seekTo(item.lineIdx);
          }
        });
        currentPara.appendChild(span);
      });

      // Tap on page turns forward or backward when paused
      pageEl.addEventListener('click', (e) => {
        if (JeevesReader.isPlaying && e.target.closest('.book-sentence')) return;
        // A corner click has already started a turn, so don't start a second one
        if (activeStoryBookFlip && activeStoryBookFlip.getState() === 'flipping') return;
        const rect = pageEl.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        if (clickX < rect.width * 0.35) {
          if (activeStoryBookFlip) activeStoryBookFlip.flipPrev();
        } else {
          if (activeStoryBookFlip) activeStoryBookFlip.flipNext();
        }
      });

      const folio = document.createElement('div');
      folio.className = 'story-page-folio';
      folio.textContent = `— ${pIdx + 1} —`;

      pageEl.appendChild(bodyEl);
      pageEl.appendChild(folio);
      bookEl.appendChild(pageEl);
    });

    const initialLine = typeof keepLine === 'number' ? keepLine : (JeevesReader.currentIndex || 0);
    const initialPage = (typeof storyLineToPageMap[initialLine] === 'object' ? storyLineToPageMap[initialLine].startPage : storyLineToPageMap[initialLine]) || 0;

    // Blank temporary clones created on single-page backside turns
    const genuinePages = new Set(bookEl.querySelectorAll('.story-book-page'));
    const backObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1 && node.classList.contains('story-book-page') && !genuinePages.has(node)) {
            node.classList.add('story-page-blank-back');
          }
        });
      });
    });
    backObserver.observe(bookEl, { childList: true, subtree: true });

    if (window.St && window.St.PageFlip) {
      setTimeout(() => {
        try {
          activeStoryBookFlip = new window.St.PageFlip(bookEl, {
            width: pWidth,
            height: pHeight,
            size: 'fixed',
            startPage: initialPage,
            showCover: false,
            usePortrait: isMobile,
            disableFlipByClick: true,
            maxShadowOpacity: 0.25,
            mobileScrollSupport: true
          });
        activeStoryBookFlip.loadFromHTML(bookEl.querySelectorAll('.story-book-page'));

        // Let the app's own page turns through the library's corner-click filter
        const book = activeStoryBookFlip;
        ['flip', 'flipNext', 'flipPrev'].forEach(name => {
          const original = book[name].bind(book);
          book[name] = (...args) => {
            const settings = book.getSettings();
            settings.disableFlipByClick = false;
            original(...args);
            settings.disableFlipByClick = true;
          };
        });

        overlay.querySelector('#story-reader-prev').onclick = () => activeStoryBookFlip.flipPrev();
        overlay.querySelector('#story-reader-next').onclick = () => activeStoryBookFlip.flipNext();
        syncStoryBookHighlight(initialLine);
      } catch (e) {
        console.warn('Story reader initialization skipped:', e);
      }
      hideStoryLoader();
      updateReaderBar();
    }, 60);
  } else {
    hideStoryLoader();
  }
}

// Re-flow the pages after a zoom, resize or rotation, keeping the reader's place
let storyResizeTimer;
let storyWindowSize = window.innerWidth + 'x' + window.innerHeight;
window.addEventListener('resize', () => {
  clearTimeout(storyResizeTimer);
  storyResizeTimer = setTimeout(() => {
    const size = window.innerWidth + 'x' + window.innerHeight;
    if (size === storyWindowSize) return;
    storyWindowSize = size;
    const overlay = document.getElementById('story-book-reader-overlay');
    if (!overlay || !overlay.classList.contains('open') || !activeStoryBookFlip) return;
    let line = JeevesReader.currentIndex || 0;
    if (!JeevesReader.isPlaying) {
      const page = activeStoryBookFlip.getCurrentPageIndex();
      const found = storyLineToPageMap.findIndex(m => m && m.endPage >= page);
      if (found >= 0) line = found;
    }
    openStoryBookModal(overlay.storyShown, line);
  }, 300);
});

function flipToStoryPage(targetPage) {
  if (!activeStoryBookFlip || targetPage === undefined) return;
  // Ignore a repeat request while that same turn is still under way
  if (activeStoryBookFlip.getState() === 'flipping' && activeStoryBookFlip.storyTarget === targetPage) return;
  activeStoryBookFlip.storyTarget = targetPage;
  const curPage = activeStoryBookFlip.getCurrentPageIndex();
  const isPortrait = activeStoryBookFlip.getOrientation() === 'portrait';
  if (isPortrait) {
    if (curPage !== targetPage) activeStoryBookFlip.flip(targetPage);
  } else {
    if (targetPage < curPage || targetPage > curPage + 1) {
      activeStoryBookFlip.flip(targetPage);
    }
  }
}

function importLocalFileAsStory(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const story = {
      id: 'private_' + Date.now(),
      title: file.name.replace(/\.[^/.]+$/, ''),
      rawLit: e.target.result,
      isPrivate: true
    };
    state.customStories.push(story);
    localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories));
    renderLibrary();
  };
  reader.readAsText(file);
}

function syncStoryBookHighlight(lineIdx) {
  const overlay = document.getElementById('story-book-reader-overlay');
  if (!overlay || !overlay.classList.contains('open')) return;

  overlay.querySelectorAll('.book-sentence.active').forEach(el => el.classList.remove('active'));
  overlay.querySelectorAll(`.book-sentence[data-line-idx="${lineIdx}"]`).forEach(el => el.classList.add('active'));

  const mapping = storyLineToPageMap[lineIdx];
  const targetPage = typeof mapping === 'object' ? mapping.startPage : mapping;
  flipToStoryPage(targetPage);
}

// --- Generalized Artifact & Notes Engine ---
  
function getArtifactContext(storageKey, identifier) {
  const items = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const artifact = items.find(i => (i.name || i.title || '').toLowerCase() === identifier.toLowerCase());
  return artifact ? `Active Context Reference (${storageKey}): ${JSON.stringify(artifact)}` : null;
}

function updateArtifactInStorage(storageKey, updatedArtifact) {
  let items = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (storageKey === LS_KEY_RECIPES) updatedArtifact.timestamp = Date.now();
  let idx = items.findIndex(i => i.id === updatedArtifact.id);
  if (idx === -1) idx = items.findIndex(i => (i.title || i.name || '').toLowerCase() === (updatedArtifact.title || updatedArtifact.name || '').toLowerCase());
  if (idx !== -1) updatedArtifact.id = items[idx].id;
  if (idx !== -1) {
    items[idx] = updatedArtifact = { ...items[idx], ...updatedArtifact };
    localStorage.setItem(storageKey, JSON.stringify(items));
  } else {
    items.push(updatedArtifact);
    localStorage.setItem(storageKey, JSON.stringify(items));
  }
  if (storageKey === LS_KEY_RECIPES) {
    state.recipes = items;
    pushRecipeToCloud(updatedArtifact);
  }
}

function addNoteToArtifact(storageKey, artifactId, noteText, outcomeText = '') {
  let items = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const artifact = items.find(i => i.id === artifactId);
  if (artifact) {
    if (!artifact.notes) artifact.notes = [];
    artifact.notes.push({
      timestamp: Date.now(),
      adjustment: noteText,
      outcome: outcomeText
    });
    updateArtifactInStorage(storageKey, artifact);
  }
}

let unsubscribeSuggestions = null;

function listenForSuggestions() {
  if (!window.db) return;
  if (unsubscribeSuggestions) unsubscribeSuggestions();
  
  unsubscribeSuggestions = window.db.collection('suggestions')
    .orderBy('createdAt', 'desc')
    .onSnapshot(snapshot => {
      const suggestions = [];
      snapshot.forEach(doc => suggestions.push({ id: doc.id, ...doc.data() }));
      const isOwner = currentUser && currentUser.email === 'pulsipherd@gmail.com';
      const unresolved = suggestions.filter(s => !s.resolved);
      
      const flag = document.getElementById('settings-flag');
      if (flag) {
        flag.style.display = (isOwner && unresolved.length > 0) ? 'inline-block' : 'none';
      }

      const bannerContainer = document.getElementById('suggestion-banner-container');
      const suggestionLink = document.getElementById('suggestion-link-trigger');
      if (bannerContainer && suggestionLink) {
        if (isOwner && unresolved.length > 0) {
          const honorific = state.honorific || 'Sir';
          suggestionLink.textContent = `Would you like to implement one of the feature suggestions, ${honorific}?`;
          bannerContainer.style.display = 'block';
          suggestionLink.onclick = (e) => {
            e.preventDefault();
            openModal();
            setTimeout(() => {
              const stepV = document.getElementById('settings-step-v');
              if (stepV) {
                stepV.scrollIntoView({ behavior: 'smooth', block: 'center' });
                stepV.style.transition = 'background-color 0.5s';
                stepV.style.backgroundColor = 'rgba(139, 0, 0, 0.08)';
                setTimeout(() => { stepV.style.backgroundColor = ''; }, 1500);
              }
            }, 100);
          };
        } else {
          bannerContainer.style.display = 'none';
        }
      }
      
      const listEl = document.getElementById('admin-suggestions-list');
      if (listEl) {
        if (suggestions.length === 0) {
          listEl.innerHTML = '<p style="font-size:12px; color:var(--mist); text-align:center; margin:8px 0;">No suggestions received yet.</p>';
          return;
        }
        const sorted = [...suggestions].sort((a, b) => {
          if (!!a.resolved !== !!b.resolved) return a.resolved ? 1 : -1;
          const orderA = (typeof a.order === 'number' && !isNaN(a.order)) ? a.order : Infinity;
          const orderB = (typeof b.order === 'number' && !isNaN(b.order)) ? b.order : Infinity;
          if (orderA !== orderB) return orderA - orderB;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
        listEl.innerHTML = sorted.map(s => {
          const votes = s.votes || 0;
          if (isOwner) {
            return `
              <div style="padding:6px 8px; border-bottom:1px solid var(--hairline); display:flex; gap:8px; align-items:center; font-size:12px;${s.resolved ? ' opacity: 0.55;' : ''}">
                <div style="display:flex; flex-direction:column; align-items:center; flex-shrink:0;">
                  <span style="font-size:10px; color:var(--brass-bright); font-weight:600; line-height:1; margin-bottom:2px;">+${votes}</span>
                  <input type="number" min="1" step="1" placeholder="#" value="${(typeof s.order === 'number' && !isNaN(s.order)) ? s.order : ''}" onchange="updateSuggestionOrder('${s.id}', this.value)" style="width:38px; height:24px; text-align:center; font-size:11px; padding:2px; background:var(--ink-panel-2); color:var(--parchment); border:1px solid var(--hairline); border-radius:4px;">
                </div>
                <div style="flex:1;">
                  <strong style="${s.resolved ? 'text-decoration: line-through;' : ''}">${escapeHtml(s.authorName || 'Anonymous')}</strong>: <span style="${s.resolved ? 'text-decoration: line-through;' : ''}">${escapeHtml(s.text)}</span>
                  <div style="font-size:10px; color:var(--mist);">${new Date(s.createdAt).toLocaleString()}</div>
                </div>
                <button type="button" onclick="toggleSuggestionResolved('${s.id}', ${!s.resolved})" style="font-size:11px; padding:2px 6px; flex-shrink:0;">${s.resolved ? 'Reopen' : 'Resolve'}</button>
              </div>
            `;
          } else {
            return `
              <div style="padding:6px 8px; border-bottom:1px solid var(--hairline); display:flex; gap:8px; align-items:center; font-size:12px;${s.resolved ? ' opacity: 0.55;' : ''}">
                <button type="button" onclick="upvoteSuggestion('${s.id}')" title="Vote for this suggestion" style="padding:4px 8px; font-size:11px; background:var(--ink-panel-2); color:var(--parchment); border:1px solid var(--hairline); border-radius:4px; flex-shrink:0; cursor:pointer; display:flex; flex-direction:column; align-items:center; min-width:38px;">
                  <span style="font-weight:bold; color:var(--brass-bright);">+1</span>
                  <span style="font-size:10px; color:var(--mist);">${votes}</span>
                </button>
                <div style="flex:1;">
                  <strong style="${s.resolved ? 'text-decoration: line-through;' : ''}">${escapeHtml(s.authorName || 'Anonymous')}</strong>: <span style="${s.resolved ? 'text-decoration: line-through;' : ''}">${escapeHtml(s.text)}</span>
                  <div style="font-size:10px; color:var(--mist);">${new Date(s.createdAt).toLocaleString()}</div>
                </div>
                ${s.resolved ? '<span style="font-size:11px; color:var(--mist); font-style:italic;">Resolved</span>' : ''}
              </div>
            `;
          }
        }).join('');
      }
    }, err => console.warn('Suggestions listener error:', err));
}

window.upvoteSuggestion = async function(id) {
  if (!window.db || typeof firebase === 'undefined') return;
  try {
    await window.db.collection('suggestions').doc(id).update({
      votes: firebase.firestore.FieldValue.increment(1)
    });
  } catch(e) { console.error('Failed to upvote suggestion:', e); }
};

window.updateSuggestionOrder = async function(id, orderVal) {
  if (!window.db) return;
  const num = orderVal === '' ? null : Number(orderVal);
  try {
    await window.db.collection('suggestions').doc(id).update({
      order: (num !== null && !isNaN(num)) ? num : null
    });
  } catch(e) { console.error('Failed to update suggestion order:', e); }
};

window.toggleSuggestionResolved = async function(id, resolved) {
  if (!window.db) return;
  try {
    await window.db.collection('suggestions').doc(id).update({ resolved });
  } catch(e) { console.error('Failed to update suggestion:', e); }
};

async function submitUserSuggestion() {
  const input = document.getElementById('suggestion-input');
  if (!input || !input.value.trim()) return;
  const text = input.value.trim();
  input.value = '';
  
  try {
    await window.db.collection('suggestions').add({
      text,
      authorEmail: currentUser ? currentUser.email : 'guest',
      authorName: currentUser ? (currentUser.displayName || currentUser.email) : 'Visitor',
      createdAt: Date.now(),
      resolved: false,
      votes: 0
    });
    alert('Thank you! Your suggestion has been recorded.');
  } catch(e) {
      console.error('Detailed suggestion submission error:', e);
      alert('Unable to submit suggestion at this moment: ' + (e.message || e));
  }
}

  function prepareConvoForSync(convo) {
    if (!convo) return null;
    const clone = JSON.parse(JSON.stringify(convo));
    if (Array.isArray(clone.history)) {
      clone.history = clone.history.map(turn => {
        if (!turn) return turn;
        const sanitizedTurn = { ...turn };
        // Full-size image data URLs live in turn.images; they must never go to Firestore (1 MiB doc limit).
        // The text description of each image is already folded into parts by stripImageParts below.
        delete sanitizedTurn.images;
        delete sanitizedTurn.imageDescriptions;
        if (Array.isArray(sanitizedTurn.parts)) {
          sanitizedTurn.parts = stripImageParts(sanitizedTurn.parts, sanitizedTurn.imageDescriptions || turn.imageDescriptions);
          sanitizedTurn.parts = sanitizedTurn.parts.map(p => {
            if (!p) return p;
            const cleanPart = { ...p };
            if (cleanPart.inlineData && cleanPart.inlineData.data) {
              cleanPart.inlineData = { mimeType: cleanPart.inlineData.mimeType, data: '' };
            }
            if (cleanPart.inline_data && cleanPart.inline_data.data) {
              cleanPart.inline_data = { mime_type: cleanPart.inline_data.mime_type, data: '' };
            }
            if (typeof cleanPart.text === 'string' && /^File attached \(/.test(cleanPart.text) && cleanPart.text.length > 6000) {
              cleanPart.text = cleanPart.text.slice(0, 6000) + '\n\n[…attachment truncated in saved history to save space…]\n```';
            }
            if (typeof cleanPart.text === 'string' && cleanPart.text.length > 100000) {
              cleanPart.text = cleanPart.text.slice(0, 100000) + '\n\n[…Large text truncated for cloud backup…]';
            }
            return cleanPart;
          });
        }
        if (state.persona !== 'coder' && typeof sanitizedTurn.text === 'string' && sanitizedTurn.text.length > 500000) {
          sanitizedTurn.text = sanitizedTurn.text.slice(0, 500000) + '\n\n[…Large text truncated for cloud backup…]';
        }
        return sanitizedTurn;
      });

      if (clone.history.length > 80) {
        clone.history = clone.history.slice(-80);
      }
      // Firestore documents max out at 1 MiB; keep a safety margin and drop the oldest turns if needed.
      const approxBytes = h => new Blob([JSON.stringify(h)]).size;
      while (clone.history.length > 2 && approxBytes(clone.history) > 900000) {
        clone.history.shift();
      }
    }
    return clone;
  }

  async function syncConvoToCloud(convo) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined) || !convo) return;
    const payload = prepareConvoForSync(convo);
    if (!payload) return;
    try {
      await window.db
        .collection('users')
        .doc(window.auth.currentUser.uid)
        .collection('conversations')
        .doc(convo.id)
        .set({
          title: payload.title || 'Main Conversation',
          history: payload.history || [],
          updatedAt: payload.updatedAt || Date.now()
        }, { merge: true });
    } catch (e) {
      console.error(`Cloud sync failed, ${state.honorific}:`, e, 'convo:', convo.id);
      if (e && /exceeds the maximum allowed size|too large|invalid-argument/i.test(String(e.message || e))) {
        console.warn('Conversation too large for Firestore even after stripping; consider starting a new chat.');
      }
    }
  }

    let syncInFlight = false;
  async function syncNow(btn) {
    if (syncInFlight) return;
    const reset = (label, ms) => setTimeout(() => {
      const b = document.getElementById('sync-now-btn') || btn;
      if (b) { b.textContent = '⟳'; b.disabled = false; }
    }, ms);
    const show = label => {
      const b = document.getElementById('sync-now-btn') || btn;
      if (b) b.textContent = label;
    };
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined)) {
      show('Sign in first'); reset('', 2500); return;
    }
    syncInFlight = true;
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    clearTimeout(cloudSyncTimer);
    let pushed = 0, pulled = 0, failed = 0, fatal = false;
    try {
      const col = window.db.collection('users').doc(window.auth.currentUser.uid).collection('conversations');
      const snapshot = await col.get({ source: 'server' });
      const cloud = new Map();
      snapshot.forEach(d => cloud.set(d.id, { id: d.id, ...d.data() }));

      // PUSH: anything local that is newer than (or missing from) the cloud
      for (const convo of state.conversations) {
        if (!convo || !Array.isArray(convo.history) || convo.history.length === 0) continue;
        const remote = cloud.get(convo.id);
        if (remote && (remote.updatedAt || 0) >= (convo.updatedAt || 0)) continue;
        try {
          const payload = prepareConvoForSync(convo);
          await col.doc(convo.id).set({
            title: payload.title || 'Main Conversation',
            history: payload.history || [],
            updatedAt: payload.updatedAt || Date.now()
          }, { merge: true });
          pushed++;
        } catch (e) {
          failed++;
          console.error('Sync push failed for conversation', convo.id, e);
        }
      }

      // PULL: anything in the cloud that is newer than (or missing from) this device
      let activePulled = false;
      cloud.forEach(remote => {
        const local = state.conversations.find(c => c.id === remote.id);
        if (local && (local.updatedAt || 0) >= (remote.updatedAt || 0)) return;
        const remoteHistory = Array.isArray(remote.history) ? remote.history : [];
        if (local && local.history && local.history.length > 0 && remoteHistory.length === 0) return;
        if (remote.id === state.activeId && sendBtn && sendBtn.disabled) return; // reply in progress; don't swap chat under it
        const incoming = { id: remote.id, title: remote.title || 'Main Conversation', history: remoteHistory, updatedAt: remote.updatedAt || Date.now() };
        let saved = incoming;
        if (local) { Object.assign(local, incoming); saved = local; } else { state.conversations.push(incoming); }
        saveConvoToIDB(saved);
        if (remote.id === state.activeId) { state.history = saved.history; activePulled = true; }
        pulled++;
      });

      if (activePulled) replayHistory();
      if (archiveOverlay && archiveOverlay.classList.contains('open')) renderArchives();
    } catch (e) {
      fatal = true;
      console.error('Sync failed:', e);
    } finally {
      syncInFlight = false;
    }
    if (fatal) show('⚠ Sync failed');
    else if (failed) show(`⚠ ${failed} failed`);
    else if (!pushed && !pulled) show('✓ In sync');
    else show(`✓ ${pushed}↑ ${pulled}↓`);
    console.log(`Sync complete: ${pushed} pushed, ${pulled} pulled, ${failed} failed.`);
    reset('', 3000);
  }

  function stripImageParts(parts, descriptions) {
    const isImage = p => p && (p.inlineData || p.inline_data);
    if (!parts.some(isImage)) return parts;
    const kept = parts.filter(p => !isImage(p));
    const described = (descriptions || []).filter(Boolean);
    const note = described.length
      ? described.map((d, i) => `[Image ${i + 1} (description generated automatically): ${d}]`).join('\n')
      : '[Image removed to save space]';
    const target = kept.find(p => p.text);
    if (target) return kept.map(p => p === target ? { ...p, text: note + ' ' + p.text } : p);
    return [{ text: note }, ...kept];
  }

  function conversationsForStorage(data = state.conversations) {
    return JSON.stringify(data, function(key, value) {
      if (key === 'parts' && Array.isArray(value)) {
        return stripImageParts(value, this.imageDescriptions).map(p => (p && typeof p.text === 'string' && p.text.length > 20000 && /^File attached \(/.test(p.text))
          ? { ...p, text: p.text.slice(0, 6000) + '\n\n[…attachment truncated in saved history to save space…]\n```' }
          : p);
      }
      return value;
    });
  }

  function saveConvoToIDB(convo) {
    if (!convo) return;
    chapterStore.set('convo:' + convo.id, JSON.parse(conversationsForStorage(convo)));
  }

  function persistHistory(){
    const idx = state.conversations.findIndex(c => c.id === state.activeId);
    if (idx !== -1) {
      state.conversations[idx].history = state.history;
      state.conversations[idx].updatedAt = Date.now();
      saveConvoToIDB(state.conversations[idx]);
    }
    try { localStorage.setItem(LS_KEY_ACTIVE, state.activeId); } catch(e){}

    if (isAuthenticated && window.db && (window.auth != null ? window.auth.currentUser : undefined)) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = setTimeout(() => {
        const activeConvo = state.conversations.find(c => c.id === state.activeId);
        if (activeConvo) syncConvoToCloud(activeConvo);
      }, 1500);
    }
  }

  function autoResizeInput(){
    if (!inputEl) return;
    const maxHeight = Math.round(window.innerHeight * 0.45);
    inputEl.style.height = 'auto';
    const newHeight = Math.min(inputEl.scrollHeight, maxHeight);
    inputEl.style.height = newHeight + 'px';
    inputEl.style.overflowY = inputEl.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }

  const WODEHOUSE_THINKING_PHRASES = [
    "Jeeves is engaging the old cerebellum",
    "Jeeves is feeding the intellect on a bit of fish",
    "Jeeves' massive brain is in motion",
    "Jeeves' old lemon is functioning smoothly",
    "Ripples of thought are stirring the grey matter",
    "Jeeves is allowing the cerebellum to simmer gently",
    "Jeeves is bringing the giant intellect to bear upon the problem",
    "Jeeves' mental machinery is ticking over",
    "Jeeves is consulting the vast mental encyclopaedia"
  ];
  let thinkingInterval = null;

  function startThinkingAnimation() {
    stopThinkingAnimation();
    const el = document.getElementById('jeeves-thinking');
    if (!el) return;
    el.style.whiteSpace = 'nowrap';
    const phrase = WODEHOUSE_THINKING_PHRASES[Math.floor(Math.random() * WODEHOUSE_THINKING_PHRASES.length)];
    let count = 3, growing = true;
    el.textContent = phrase + '...';
    thinkingInterval = setInterval(() => {
      const maxW = el.clientWidth || (el.parentElement != null ? el.parentElement.clientWidth : undefined) || 0;
      if (growing) {
        count++;
        el.textContent = phrase + '.'.repeat(count);
        if (maxW && el.scrollWidth > maxW + 2) {
          growing = false;
          count = Math.max(3, count - 2);
          el.textContent = phrase + '.'.repeat(count);
        }
      } else {
        count--;
        el.textContent = phrase + '.'.repeat(count);
        if (count <= 3) growing = true;
      }
    }, 1000);
  }

  function stopThinkingAnimation() {
    if (thinkingInterval) {
      clearInterval(thinkingInterval);
      thinkingInterval = null;
    }
    const el = document.getElementById('jeeves-thinking');
    if (el) el.textContent = '';
  }

  function primeAudioSession() {
    const silentAudio = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
    silentAudio.play().catch(() => {});
  }

  function applyArtifactUpdates(marker, lastBubble) {
  const updateMatch = (marker || '').match(/\[UPDATE_ARTIFACT:({[\s\S]+})\]/);
  if (updateMatch) {
    try {
      const data = JSON.parse(updateMatch[1]);
      const storageKey = LS_KEY_RECIPES;
      const artifact = data.artifact; // The full updated object
      
      updateArtifactInStorage(storageKey, artifact);
      
      // Visual confirmation for you, Sir
      const confirm = document.createElement('div');
      confirm.style.fontSize = '0.8em';
      confirm.style.color = 'var(--brass-bright)';
      confirm.textContent = `✓ Artifact "${artifact.name || artifact.title}" updated successfully.`;
      lastBubble.appendChild(confirm);
    } catch (e) {
      console.error("Jeeves: Failed to harvest artifact update", e);
    }
  }
}

  async function describeTurnImages(turn, userText) {
    const images = turn.parts.filter(p => p.inlineData);
    const key = getKeyForConvoType('general');
    if (!images.length || !key) return;
    const url = `https://generativelanguage.googleapis.com/v1beta/${getModelForConvoType('general')}:generateContent?key=${encodeURIComponent(key)}`;

    const descriptions = [];
    for (const img of images) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [
              img,
              { text: `Describe this image thoroughly so that an assistant who cannot see it could answer detailed follow-up questions. Transcribe any visible text, code, error messages, numbers and interface labels exactly. Note layout, colors, and anything notable. The user attached it with this message: "${userText || '(no message)'}". Return only the description.` }
            ] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 2000 }
          })
        });
        if (!resp.ok) { console.warn('Image description failed:', resp.status, await resp.text()); descriptions.push(''); continue; }
        const data = await resp.json();
        descriptions.push(((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? data.candidates[0].content.parts : undefined) : undefined) : undefined) || []).filter(p => !p.thought).map(p => p.text || '').join('').trim());
      } catch (e) { console.warn('Image description error:', e); descriptions.push(''); }
    }
    if (descriptions.some(Boolean)) {
      turn.imageDescriptions = descriptions;
      persistHistory();
    }
  }

  // ---------- Voice conversation switching ----------
  let switchDialog = null;   // { stage: 'asking' | 'confirming', candidates: [], idx: 0, misses: 0, at: ms }

  function convoStartedAt(c) {
    if (/^\d{12,}$/.test(String(c.id))) return Number(c.id);          // new chats use their creation time as the id
    const first = (c.history || []).find(t => t.timestamp);
    return first ? first.timestamp : 0;
  }

  function convoLastAddedAt(c) {
    const h = c.history || [];
    for (let i = h.length - 1; i >= 0; i--) if (h[i].timestamp) return h[i].timestamp;
    return c.updatedAt || 0;
  }

  function spokenWhen(ms) {
    if (!ms) return 'at a time I cannot determine';
    const d = new Date(ms), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((day(now) - day(d)) / 86400000);
    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (days === 0) return `today at ${time}`;
    if (days === 1) return `yesterday at ${time}`;
    if (days > 1 && days < 7) return `${d.toLocaleDateString('en-US', { weekday: 'long' })} at ${time}`;
    const opts = { month: 'long', day: 'numeric' };
    if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
    return `on ${d.toLocaleDateString('en-US', opts)}`;
  }

  // A short spoken date for lists: "today", "yesterday", "Friday", "November 6".
  function briefWhen(ms) {
    if (!ms) return 'date unknown';
    const d = new Date(ms), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((day(now) - day(d)) / 86400000);
    if (days === 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days > 1 && days < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
    const opts = { month: 'long', day: 'numeric' };
    if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('en-US', opts);
  }

  // Ranks conversations against a spoken description: title words count most, body text a little.
  function findConversationsByVoice(query) {
    const norm = query.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();
    const STOP = new Set(['the','and','about','that','this','one','conversation','conversations','chat','chats','with','our','from','were','was','had','have','talking','talked','discussing','discussion','regarding','concerning','please','jeeves','switch','change','last','week','yesterday','today','earlier','some','those','these','for','you','your','can','could','would','let','lets']);
    const words = norm.split(' ').map(w => w.replace(/'s$/, '')).filter(w => w.length > 2 && !STOP.has(w));
    const pool = state.conversations.filter(c => (c.history || []).length > 0);
    if (!words.length) {
      if (/\b(last|latest|recent|previous)\b/.test(norm)) {
        return pool.filter(c => c.id !== state.activeId).sort((a, b) => convoLastAddedAt(b) - convoLastAddedAt(a)).slice(0, 3);
      }
      return [];
    }
    const stem = (w) => (w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w);
    return pool.map(c => {
      const title = (c.title || '').toLowerCase();
      const body = (c.history || []).map(t => (t.parts || []).map(p => p.text || '').join(' ')).join(' ').toLowerCase();
      let score = 0;
      for (const w of words) {
        const s = stem(w);
        if (title.includes(s)) score += 3;
        if (body.includes(s)) score += 1;
      }
      return { c, score };
    }).filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score || convoLastAddedAt(b.c) - convoLastAddedAt(a.c))
      .slice(0, 3).map(x => x.c);
  }

  // Returns true if the utterance belonged to the switching dialogue (so it is not sent to the model).
  function handleConversationSwitch(text) {
    const norm = text.toLowerCase().replace(/[.,!?;:"]/g, ' ').replace(/\s+/g, ' ').trim();
    const hon = state.honorific;
    const say = (t) => { if (isAutoSpeakEnabled) speak(t); };
    const consume = () => { inputEl.value = ''; autoResizeInput(); overheardTrimmed = false; return true; };

    // ---- Listing the options ----
    const wantsOptions = /\boptions\b|\bchoices\b|what (do|have) i (have|got)|which ones|what are (they|my|the)|read (them|me|out)|remind me|list (them|my|the|all)|show me (them|my|the)/.test(norm);
    const wantsMore = !!(switchDialog && switchDialog.listed) && /^(more|next|the next|go on|continue|older|keep going|and more)\b/.test(norm);
    const pickIndex = () => {
      const ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3, '5th': 4 };
      const NUM = { one: 0, two: 1, three: 2, four: 3, five: 4, '1': 0, '2': 1, '3': 2, '4': 3, '5': 4 };
      let m = norm.match(/\b(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)\b/);
      if (m) return ORD[m[1]];
      m = norm.match(/^(?:(?:number|option|choice|the)\s+)?(one|two|three|four|five|[1-5])(?:\s+(?:please|one))?$/);
      return m ? NUM[m[1]] : -1;
    };
    const listOptions = (offset) => {
      const all = state.conversations
        .filter(c => (c.history || []).length > 0 && c.id !== state.activeId)
        .sort((a, b) => convoLastAddedAt(b) - convoLastAddedAt(a));
      const page = all.slice(offset, offset + 5);
      if (!page.length) {
        say(offset ? `That is all of them, ${hon}.` : `I'm afraid there are no other conversations on file, ${hon}.`);
        if (offset && switchDialog) switchDialog.at = Date.now(); else switchDialog = null;
        return consume();
      }
      const nums = ['One', 'Two', 'Three', 'Four', 'Five'];
      const spoken = page.map((c, i) => `${nums[i]}, ${c.title}, ${briefWhen(convoLastAddedAt(c))}.`).join(' ');
      const more = all.length > offset + 5 ? ' Or say more for older ones.' : '';
      switchDialog = { stage: 'asking', candidates: [], idx: 0, misses: 0, at: Date.now(), listed: page, offset };
      say(`${offset ? 'The next ones' : 'Your most recent conversations'}, ${hon}. ${spoken} Which would you like? Say its number or its name.${more}`);
      return consume();
    };

    if (switchDialog && Date.now() - switchDialog.at > 90000) switchDialog = null;   // went stale

    const offer = () => {
      const d = switchDialog;
      const c = d.candidates[d.idx];
      if (!c) {
        switchDialog = { stage: 'asking', candidates: [], idx: 0, misses: 1, at: Date.now(), listed: d.listed, offset: d.offset };
        say(`I have no further candidates, ${hon}. Perhaps you might describe it differently?`);
        return consume();
      }
      d.stage = 'confirming'; d.misses = 0; d.at = Date.now();
      say(`I found ${d.idx ? 'another' : 'one'} titled ${c.title}, begun ${spokenWhen(convoStartedAt(c))}, and its last entry was ${spokenWhen(convoLastAddedAt(c))}. Shall I switch to it, ${hon}?`);
      return consume();
    };

    const runSearch = (query) => {
      const prevMisses = switchDialog ? switchDialog.misses : 0;
      const cands = findConversationsByVoice(query);
      if (!cands.length) {
        if (prevMisses >= 1) {
          switchDialog = null;
          say(`I'm afraid I cannot find it, ${hon}. We shall stay as we are.`);
        } else {
          switchDialog = { stage: 'asking', candidates: [], idx: 0, misses: 1, at: Date.now() };
          say(`I'm afraid I can't find a conversation matching that, ${hon}. Might you try different words?`);
        }
        return consume();
      }
      if (cands[0].id === state.activeId) {
        switchDialog = null;
        say(`We are already in that conversation, ${hon}.`);
        return consume();
      }
      switchDialog = { stage: 'confirming', candidates: cands, idx: 0, misses: 0, at: Date.now() };
      return offer();
    };

    if (switchDialog && /\b(never ?mind|cancel|forget it|stay here|stay put|leave it)\b/.test(norm)) {
      switchDialog = null;
      say(`Very good, ${hon}. We shall remain where we are.`);
      return consume();
    }

    if (switchDialog && switchDialog.stage === 'confirming') {
      if (/^(yes|yeah|yep|yup|sure|certainly|correct|affirmative|indeed|please do|do it|go ahead|by all means|that'?s (the one|right|it)|that is (the one|right))\b/.test(norm)) {
        const c = switchDialog.candidates[switchDialog.idx];
        switchDialog = null;
        switchToConversation(c.id);
        say(`Very good, ${hon}. We are now in ${c.title}.`);
        return consume();
      }
      if (/^(no|nope|nah|not that one|wrong|next|the other|another|try another)\b/.test(norm)) {
        switchDialog.idx++;
        return offer();
      }
      if (++switchDialog.misses >= 2) { switchDialog = null; return false; }   // not part of the dialogue: treat as an ordinary message
      say(`Forgive me, ${hon}. Was that a yes or a no?`);
      return consume();
    }

    if (switchDialog && switchDialog.stage === 'asking') {
      if (wantsMore) return listOptions((switchDialog.offset || 0) + 5);
      if (wantsOptions) return listOptions(0);
      if (switchDialog.listed) {
        const i = pickIndex();
        if (i >= 0 && i < switchDialog.listed.length) {
          switchDialog.candidates = [switchDialog.listed[i]];
          switchDialog.idx = 0;
          return offer();
        }
      }
      return runSearch(norm);
    }

    // Starting a new dialogue
    if (!switchDialog && norm.split(' ').length <= 12 && /\b(conversations?|chats?)\b/.test(norm) && wantsOptions) {
      switchDialog = { stage: 'asking', candidates: [], idx: 0, misses: 0, at: Date.now() };
      return listOptions(0);
    }
    const isQuestion = /^(how|why|what|where|when|who|which|can you explain|do you)\b/.test(norm);
    if (norm.split(' ').length <= 14 && !isQuestion &&
        /\b(switch|change|swap|go)\b/.test(norm) && /\b(conversations?|chats?)\b/.test(norm)) {
      const named = norm.match(/\b(?:about|called|titled|named|regarding|concerning)\s+(.+)$/) ||
                    norm.match(/\b(?:switch|change|swap|go)\s+(?:over\s+)?to\s+(?:the\s+|our\s+|my\s+)?(.+?)\s+(?:conversation|chat)\b/);
      if (named) return runSearch(named[1]);
      switchDialog = { stage: 'asking', candidates: [], idx: 0, misses: 0, at: Date.now() };
      say(`Certainly, ${hon}. Which conversation would you like? You may also ask for the options.`);
      return consume();
    }
    return false;
  }

  async function sendMessage(){
    primeAudioSession(); // Prime the session immediately
    stopListening();
    const text = inputEl.value.trim();
    if (!text && pendingAttachments.length === 0) return;
    if (pendingAttachments.length === 0 && handleConversationSwitch(text)) return;   // voice conversation switching

    // References are read ONLY when explicitly asked for ("References", "read the references", ...).
    // Anything else, including "yes", goes to the model as a normal message.
    const REF_REQUEST_REGEX = /^(?:(?:yes|yeah|please|certainly)\s+)*(?:(?:read|give me|let me hear|i would like|i'd like|may i have|can i have|could i have)\s+)?(?:me\s+)?(?:the\s+|those\s+|your\s+)?(?:references?|sources?|citations?)(?:\s+(?:please|now))?$/i;
    if (pendingSpokenReferences && REF_REQUEST_REGEX.test(text.replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim())) {
      const refsToRead = pendingSpokenReferences;
      pendingSpokenReferences = null;
      refsOnLastReply = false;
      overheardTrimmed = false;
      inputEl.value = '';
      autoResizeInput();
      addUserMessage(text);
      state.history.push({ role: 'user', parts: [{ text }] });
      const ackText = `Certainly, ${state.honorific}. Reading the references now.`;
      const { row, bubble } = messageRow('model');
      bubble.innerHTML = `<span style="font-family:var(--font-display); font-size:17.5px; color:var(--parchment);">${ackText}</span>`;
      if (chatEl) chatEl.appendChild(row);
      scrollToBottom();
      state.history.push({ role: 'model', parts: [{ text: ackText }], model: getModelForConvoType(state.convoType), timestamp: Date.now() });
      persistHistory();
      if (isAutoSpeakEnabled) {
        stopSpeech();
        const refLines = refsToRead.split(/\n+/).map(l => l.trim()).filter(l => l && !/^#{1,4}\s*references/i.test(l));
        refLines.forEach(line => speak(line));
        speak(`Is there anything else I may assist you with, ${state.honorific}?`);
      }
      return;
    }
    // Note: pendingSpokenReferences is deliberately kept, so "References" still works
    // after a "yes, Jeeves" detour. It is replaced when a newer reply has its own references.
    refsOnLastReply = false;

    if (!state.apiKey || !state.model) {
      openModal();
      setStatus('error', 'Jeeves requires an API key and a selected model before he may be of assistance.');
      return;
    }

    if (chatEl && chatEl.querySelector('.empty-state')) clearChatDom();

    const currentAttachments = [...pendingAttachments];
    clearPendingImages();

    inputEl.value = '';
    autoResizeInput();
    sendBtn.disabled = true;

    const userParts = [];
    currentAttachments.forEach(att => {
      if (att.type === 'image') {
        userParts.push({ inlineData: { mimeType: att.mimeType, data: att.base64Data } });
      } else {
        userParts.push({ text: `File attached (${att.fileName}):\n\`\`\`\n${att.textContent}\n\`\`\`` });
      }
    });
    if (text) userParts.push({ text });


    const imageAttachments = currentAttachments.filter(a => a.type === 'image');
    const userTurn = {
      role: 'user',
      parts: userParts,
      images: imageAttachments.map(a => a.dataUrl)
    };
    state.history.push(userTurn);
    addUserMessage(text, userTurn.images);
    const lookingLine = imageAttachments.length > 0
      ? `Allow me to look over your ${imageAttachments.length > 1 ? 'pictures' : 'picture'}, ${state.honorific}.`
      : '';
    const { bubble: modelBubble, phrase: stallPhrase } = addModelMessagePlaceholder(lookingLine);
    if (isAutoSpeakEnabled) {
      stopSpeech();
      speak(stallPhrase);
    }
    if (imageAttachments.length > 0) {
      await describeTurnImages(userTurn, text);
    }
    persistHistory();

    const usedModel = getModelForConvoType(state.convoType);
    startThinkingAnimation();
    startStallPhrases(modelBubble);

    // Ensure the placeholder is visible for at least 1500ms
    await new Promise(resolve => setTimeout(resolve, 1500));


    const wantsRecall = /\b(remember|recall|you (said|told|suggested|recommended|mentioned|advised))\b/i.test(text);
    const recentTurns = wantsRecall ? state.history : state.history.slice(-MAX_TURNS_SENT);
    const contextMessages = recentTurns.map((t, i) => ({
      role: t.role,
      parts: (i === recentTurns.length - 1 ? t.parts : stripImageParts(t.parts, t.imageDescriptions)).map(p =>
        (i < recentTurns.length - 6 && p.text && /^File attached \(/.test(p.text) && p.text.length > 1500)
          ? { text: p.text.slice(0, 1500) + '\n[…attached file trimmed from older context; ask the person to re-attach it if needed…]\n```' }
          : p)
    }));

    try {
          // Waking the voice for mobile browsers
      const wakeUp = new SpeechSynthesisUtterance('');
      window.speechSynthesis.speak(wakeUp);
      unlockAudio();
      const now = new Date().toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'short'
    });

    if (state.convoType === 'trainer') await syncTrainer();
    const systemInstruction = buildSystemInstruction() + (wantsRecall
      ? '\n- They are asking about something said earlier. Find it in this conversation, repeat what you actually said and how they responded. If it is not there, say so plainly. Never offer new advice as if you had said it before.'
      : '');
    const modeStorageMap = { 'cooking': 'jeeves_recipes' };
    const activeStorageKey = modeStorageMap[state.convoType];
    let artifactContext = '';
    
    if (activeStorageKey) {
      const exact = detectRecipeInPrompt(text);
      const exactRecipe = exact ? state.recipes.find(r => (r.title || '').toLowerCase() === exact.toLowerCase()) : null;
      if (exactRecipe) state.recipeFocus = { convoId: state.activeId, id: exactRecipe.id, name: exactRecipe.title };
      const focused = state.recipeFocus && state.recipeFocus.convoId === state.activeId ? state.recipes.find(r => r.id === state.recipeFocus.id) : null;
      const origin = focused ? state.conversations.find(c => c.id === focused.convoId && c.id !== state.activeId) : null;
      const pastTalk = origin ? recipeOriginExcerpt(origin, focused) : '';
      const context = focused ? `Active Context Reference (${activeStorageKey}): ${JSON.stringify(focused)}${pastTalk ? `\n\nEarlier conversation in which this recipe was made or discussed, for reference:\n${pastTalk}` : ''}` : null;
      if (context) {
        artifactContext = `\n\n${context}\n\nINSTRUCTION: This is a recipe the person has on file. When you suggest changes to it, do not rewrite the recipe. For each change, end your response with one marker of the form [PROPOSE_CHANGE:{"title":"<exact recipe title>","find":"<text copied verbatim from the recipe's text field>","replace":"<proposed replacement>","reason":"<one short sentence>"}]. Each marker must be valid single-line JSON, with line breaks inside strings written as \\n. Proposals are pencilled onto the card for the person to review, so do not repeat any in the proposals list with status pending. Only if the person explicitly tells you to make a change permanent here in the chat, end instead with [UPDATE_ARTIFACT:{"storageKey":"${activeStorageKey}", "artifact":{...full updated object...}}].`;
      }
    }

    const overheardAddendum = overheardTrimmed
      ? ` The person's microphone was open while they were talking with others nearby, so the message below is only the last sentence or two of what was overheard and may be missing context. Open your reply with one brief clause restating what you take them to be asking (for example, "If I understand correctly, you are asking about such-and-such, ${state.honorific}."), then answer it. If the fragment is too ambiguous to answer sensibly, ask a short clarifying question instead of guessing.`
      : '';
    overheardTrimmed = false;
    const voiceConvoAddendum = isAutoSpeakEnabled
      ? ` You are currently in a spoken, hands-free conversation — the person is likely driving or otherwise occupied and cannot type or read. Keep this in mind: favor shorter, more conversational sentences over dense written prose, and never ask them to "see below," "click a link," or "read the references," since they cannot look at the screen right now. End the spoken part of your response with one brief, natural, inviting follow-up question so the conversation can continue turn by turn without them needing to touch the screen. Place that question BEFORE the '### References' section, never after it, because the References section is not read aloud unless the person asks for it. Do not offer to read the references or mention them in speech. Keep the question genuinely relevant to what was just discussed, not generic or tacked on, and ask only one.`
      : '';
    const fullSystemInstruction = `Current date and time: ${now}. ${systemInstruction}${artifactContext}${voiceConvoAddendum}${overheardAddendum}; The date and time are already correct and already reflects your local time zone — never use Google Search to look up or double-check the date or time, and never substitute UTC or any other time zone for it. ${systemInstruction}`;

      if (!systemInstruction) throw new Error("System instruction is empty.");
      
      const url = `https://generativelanguage.googleapis.com/v1beta/${usedModel}:streamGenerateContent?alt=sse&key=${encodeURIComponent(getKeyForConvoType(state.convoType))}`;
      const temperature = state.convoType === 'research' || state.convoType === 'navigation' ? 0.3 : (state.convoType === 'coding' ? 0.4 : 0.85);
      const body = {
        contents: contextMessages,
        systemInstruction: { parts: [{ text: fullSystemInstruction }] },
        generationConfig: { temperature: temperature }
      };

      body.tools = [{ googleSearch: {} }];
      console.log('Jeeves context:', contextMessages.map((m, i) => ({ i, role: m.role, parts: m.parts.map(p => p.inlineData ? `IMAGE (${Math.round(p.inlineData.data.length / 1024)} KB)` : (p.text || '').slice(0, 120)) })));

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!resp.ok || !resp.body) {
        const errBody = await resp.json().catch(() => ({}));
        const msg = (errBody && errBody.error && errBody.error.message) || `Request failed with status ${resp.status}`;
        throw new Error(msg);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      
      let fullText = '';
      let lastSpoken = '';
      let firstChunk = true;
      let usageMetadata = null;
      let searchGroundingChunks = [];
      let searchGroundingSupports = [];
      let speechIndex = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          let payload;
          try { payload = JSON.parse(jsonStr); } catch(e){ continue; }
          if (payload.usageMetadata) usageMetadata = payload.usageMetadata;

          const candidate = payload.candidates && payload.candidates[0];
          if (!candidate) continue;

          if (candidate.groundingMetadata) {
            // console.log('Jeeves: groundingMetadata received —', {
            //   chunkCount: (candidate.groundingMetadata.groundingChunks || []).length,
            //   supportCount: (candidate.groundingMetadata.groundingSupports || []).length,
            //   raw: candidate.groundingMetadata
            // });
            if (candidate.groundingMetadata.groundingChunks) searchGroundingChunks = candidate.groundingMetadata.groundingChunks;
            if (candidate.groundingMetadata.groundingSupports) searchGroundingSupports = candidate.groundingMetadata.groundingSupports;
          }

          const parts = (candidate.content && candidate.content.parts) || [];
          const chunkText = parts.filter(p => !p.thought).map(p => p.text || '').join('');
          if (chunkText) {
            fullText += chunkText;
            if (firstChunk) {
              stopThinkingAnimation();
              modelBubble.innerHTML = '';
              firstChunk = false;
            }
            const shown = fullText.split('[[TRAINER:')[0];
            renderMarkdownInto(modelBubble, shown);

            if (isAutoSpeakEnabled) {
              const refMatch = fullText.match(/(?:^|\n)\s*(?:#{1,4}|\*\*)\s*(?:references|sources|citations)\b/i);
              const limit = refMatch ? refMatch.index : shown.length;
              let unspoken = fullText.slice(speechIndex, limit);
              let match;
              while ((match = takeSentence(unspoken))) {
                const sentence = match[0].trim();
                speechIndex += match[0].length;
                if (sentence) speak(sentence);
                unspoken = fullText.slice(speechIndex, limit);
              }
            }
          }
        }
      }

      const updateMarker = (fullText.match(/\[UPDATE_ARTIFACT:\{[\s\S]+\}\]/) || [])[0];
      if (updateMarker) {
        fullText = fullText.replace(updateMarker, '').trim();
        renderMarkdownInto(modelBubble, fullText);
      }

      const proposalJsons = (fullText.match(/\[PROPOSE_CHANGE:\{[\s\S]*?\}\]/g) || [])
        .map(tag => tag.slice('[PROPOSE_CHANGE:'.length, -1));
      if (proposalJsons.length) {
        fullText = fullText.replace(/\s*\[PROPOSE_CHANGE:\{[\s\S]*?\}\]/g, '').trim();
        renderMarkdownInto(modelBubble, fullText);
      }

      let trainerTable = '';
      if (fullText.indexOf('[[TRAINER:') >= 0) {
        const loggedDate = applyTrainerMarkers(fullText);
        if (loggedDate) trainerTable = trainerSummary(loggedDate);
        fullText = fullText.replace(/\s*\[\[TRAINER:.*\]\]/g, '').trim();
        renderMarkdownInto(modelBubble, fullText);
      }
      const openMarker = fullText.match(/\[\[OPEN_RECIPE:\s*([^\]\s]+)\s*\]\]/);
      if (openMarker) {
        fullText = fullText.replace(/\s*\[\[OPEN_RECIPE:[^\]]*\]\]/g, '').trim();
        renderMarkdownInto(modelBubble, fullText);
        const opened = state.recipes.find(r => r.id === openMarker[1]);
        if (opened) state.recipeFocus = { convoId: state.activeId, id: opened.id, name: opened.title };
      }

      let storyToRead = null;
      const storyMarker = fullText.match(/\[\[READ_STORY:\s*([^\]]+?)\s*\]\]/);
      if (storyMarker) {
        storyToRead = storyMarker[1];
        fullText = fullText.replace(/\s*\[\[READ_STORY:[^\]]*\]\]/g, '').trim();
        renderMarkdownInto(modelBubble, fullText);
      }

      // Grounding chunks contain the REAL, verified URIs Google Search found —
      // unlike anything the model might type in prose, these are guaranteed live.
      if (searchGroundingChunks.length) {
        fullText = applyGroundingFootnotes(fullText, searchGroundingChunks, searchGroundingSupports);
        renderMarkdownInto(modelBubble, fullText);
      }

      if (isAutoSpeakEnabled) {
        const refMatch = fullText.match(/(?:^|\n)\s*(?:#{1,4}|\*\*)\s*(?:references|sources|citations)\b/i);
        if (refMatch) {
          if (speechIndex < refMatch.index) {
            const trailing = fullText.slice(speechIndex, refMatch.index).trim();
            if (trailing) speak(trailing);
            speechIndex = refMatch.index;
          }
          pendingSpokenReferences = fullText.slice(refMatch.index).trim();
          refsOnLastReply = true;
        } else if (speechIndex < fullText.length) {
          const remaining = fullText.slice(speechIndex).trim();
          if (remaining) speak(remaining);
        }
      }

      // Auto-close any unbalanced code fence before it's rendered or saved,
      // so a truncated/cut-off response can never poison future turns.
      const fenceCount = (fullText.match(/```/g) || []).length;
      if (fenceCount % 2 !== 0) {
        fullText += '\n```';
      }

      if (!fullText) {
        console.error("Jeeves: Stream finished but fullText is empty.");
        fullText = "I'm terribly sorry, Sir, but my train of thought appears to have been derailed. Might we try that again?";
        renderMarkdownInto(modelBubble, fullText);
      }

      if (usageMetadata) {
        state.usageLog.push({ timestamp: Date.now(), input: usageMetadata.promptTokenCount, output: usageMetadata.candidatesTokenCount });
        state.usageLog = state.usageLog.filter(e => Date.now() - e.timestamp < 86400000);
        try { localStorage.setItem(LS_KEY_USAGE, JSON.stringify(state.usageLog)); } catch(e) {}
        updateUsageDashboard();
      }
      if (trainerTable) {
        fullText += '\n\n' + trainerTable;
        renderMarkdownInto(modelBubble, fullText);
      }
      const historyEntry = { role: 'model', parts: [{ text: fullText }], model: usedModel, timestamp: Date.now() };
      if (usageMetadata) historyEntry.usage = usageMetadata;
      state.history.push(historyEntry);
      persistHistory();
      applyArtifactUpdates(updateMarker, modelBubble);
      harvestNotesAndRecipes();
      if (proposalJsons.length) applyRecipeProposals(proposalJsons, modelBubble);

      if (usageMetadata) {
        const meta = buildMetaLine(usageMetadata, usedModel, historyEntry.timestamp);
        if (meta) modelBubble.appendChild(meta);
      }

      if (storyToRead) startStoryFromChat(storyToRead);

    } catch (err) {
      const errDiv = document.createElement('div');
      errDiv.style.color = '#942735';
      errDiv.style.marginTop = '10px';
      errDiv.style.paddingTop = '10px';
      errDiv.style.borderTop = '1px solid var(--claret)';
      errDiv.textContent = 'A regrettable difficulty has arisen: ' + err.message;
      modelBubble.appendChild(errDiv);
      
      const unavailable = /no longer available|not found|does not have access/i.test(err.message);


      if (unavailable) {
        if (!state.blacklist.includes(usedModel)) {
          state.blacklist.push(usedModel);
          persistBlacklist();
        }
        // remove the unsent user turn's pairing note isn't needed; offer a switch instead
        const alt = (state.fetchedModels || []).find(m => m.name !== usedModel && !state.blacklist.includes(m.name));
        if (alt) {
          const switchBtn = document.createElement('button');
          switchBtn.className = 'copy-btn';
          switchBtn.type = 'button';
          switchBtn.textContent = `Switch to ${shortModelName(alt.name)} and retry`;
          switchBtn.addEventListener('click', () => {
            state.model = alt.name;
            localStorage.setItem(LS_KEY_MODEL, state.model);
            inputEl.value = text;
            autoResizeInput();
            state.history.pop(); // remove the user turn we're about to resend
            persistHistory();
            if ('vibrate' in navigator) {
              navigator.vibrate(500);
            }

            const row = modelBubble.closest('.msg-row');
            if (row) row.remove();
            const userRows = chatEl.querySelectorAll('.msg-row.user');
            const lastUserRow = userRows[userRows.length - 1];
            if (lastUserRow) lastUserRow.remove();
            sendMessage();
          });
          modelBubble.appendChild(switchBtn);
        } else {
          const note = document.createElement('div');
          note.style.fontFamily = 'var(--font-ui)';
          note.style.fontSize = '12px';
          note.style.color = 'var(--mist)';
          note.textContent = 'This model has been hidden from future lists. Open Settings to choose another.';
          modelBubble.appendChild(note);
        }
      }
      if (!unavailable) {
        const retryBtn = document.createElement('button');
        retryBtn.className = 'copy-btn';
        retryBtn.type = 'button';
        retryBtn.textContent = 'Retry';
        retryBtn.addEventListener('click', () => {
          inputEl.value = text;
          autoResizeInput();
          state.history.pop(); // drop the unanswered user turn
          persistHistory();
          const row = modelBubble.closest('.msg-row');
          if (row) row.remove();
          const userRows = chatEl.querySelectorAll('.msg-row.user');
          const lastUserRow = userRows[userRows.length - 1];
          if (lastUserRow) lastUserRow.remove();
          sendMessage();
        });
        modelBubble.appendChild(retryBtn);
      }
    } finally {
      stopThinkingAnimation();
      sendBtn.disabled = false;
      // Refocus only with a mouse or trackpad, so phones don't pop up the keyboard
      if (window.matchMedia('(pointer: fine)').matches) inputEl.focus();
      // Safety net: if nothing is speaking (error, empty reply), don't leave attendant mode deaf.
      if (attendantMode && !isRecognitionActive && !isSpeaking && speechQueue.length === 0) startListening();
    }
  }

    // ---------- Speech Recognition ----------
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isRecognitionActive = false;
  let isAutoRestart = false;
  let attendantMode = false;   // true from mic tap-on until mic tap-off or "that will be all"

  // ---- Attendant mode helpers ----
  let attendantTimer = null;
  let attendantLastSpoke = 0;     // when Jeeves last finished speaking (or the mode began)
  let attendantLastHeard = 0;     // when the mic last picked up any speech
  let attendantCoughs = 0;
  let overheardTrimmed = false;   // true if the next message was cut down from a longer overheard passage
  const ATTENDANT_COUGH_EVERY_MS = 60000;   // a discreet cough after this long without Jeeves speaking...
  const ATTENDANT_QUIET_MS = 4000;          // ...but only during a lull of at least this long

  function startAttendant() {
    attendantMode = true;
    attendantLastSpoke = Date.now();
    attendantLastHeard = Date.now();
    attendantCoughs = 0;
    unlockAudio();
    toggleAutoSpeak(true);
    speak(`I'm standing by to attend you, ${state.honorific}.`);   // the mic opens when he finishes speaking
    if (attendantTimer) clearInterval(attendantTimer);
    attendantTimer = setInterval(attendantTick, 5000);
    startTips();
  }

  function endAttendant(announce) {
    attendantMode = false;
    if (attendantTimer) { clearInterval(attendantTimer); attendantTimer = null; }
    stopTips();
    stopListening();
    if (announce) {
      inputEl.value = '';          // discard whatever was overheard
      autoResizeInput();
      speak(`Very good, ${state.honorific}. Thank you, ${state.honorific}.`);
    }
  }

  function attendantTick() {
    if (!attendantMode) return;
    const busy = isSpeaking || speechQueue.length > 0 || (sendBtn && sendBtn.disabled);
    if (busy) return;
    if (!isRecognitionActive) { startListening(); return; }   // watchdog: never leave attendant mode deaf
    const now = Date.now();
    if (now - attendantLastSpoke >= ATTENDANT_COUGH_EVERY_MS && now - attendantLastHeard >= ATTENDANT_QUIET_MS) {
      attendantCoughs++;
      attendantLastSpoke = now;
      speak(attendantCoughs % 5 === 0 ? `Still standing by, ${state.honorific}.` : 'Hmm.');
    }
  }

  // ---- Rotating tips, shown in the #jeeves-thinking line while attendant mode is on ----
  const ATTENDANT_TIPS = [
    'Say “Jeeves” to send your instructions',
    'Pause after “Jeeves” and he will answer',
    'Saying “Jeeves” mid-sentence is safe',
    'Say “References” to hear his sources',
    'Say “Let’s switch conversations” to change topics',
    'Say “Yes, Jeeves” to accept his suggestion',
    'Say “That will be all” to dismiss him',
    '“Stop listening” or “You may retire” also work',
    'Tap the microphone to end attendant mode'
  ];
  const TIP_ROTATE_MS = 9000;
  let tipTimer = null, tipIndex = 0, tipShownAt = 0, tipText = '';

  function tipTick() {
    const el = document.getElementById('jeeves-thinking');
    if (!el || !attendantMode || thinkingInterval) return;   // his "thinking" phrases take priority
    const now = Date.now();
    const showingTip = !!tipText && el.textContent === tipText;
    if (showingTip && now - tipShownAt < TIP_ROTATE_MS) return;
    const next = ATTENDANT_TIPS[tipIndex++ % ATTENDANT_TIPS.length];
    const swap = () => {
      if (!attendantMode || thinkingInterval) { el.style.opacity = '1'; return; }
      tipText = next;
      el.style.whiteSpace = 'nowrap';
      el.textContent = next;
      el.style.opacity = '1';
      tipShownAt = Date.now();
    };
    el.style.transition = 'opacity .4s';
    if (showingTip) { el.style.opacity = '0'; setTimeout(swap, 400); }
    else swap();
  }

  function startTips() {
    tipIndex = 0; tipText = ''; tipShownAt = 0;
    if (tipTimer) clearInterval(tipTimer);
    tipTimer = setInterval(tipTick, 1000);
    tipTick();
  }

  function stopTips() {
    if (tipTimer) { clearInterval(tipTimer); tipTimer = null; }
    tipText = '';
    const el = document.getElementById('jeeves-thinking');
    if (el && !thinkingInterval) { el.textContent = ''; el.style.opacity = '1'; }
  }

  // Keep only the last sentence or two (max ~45 words) of what was overheard.
  function prepareOverheard(message) {
    const MAX_WORDS = 45;
    const parts = message.match(/[^.!?]+[.!?]*\s*/g) || [message];
    const words = message.trim().split(/\s+/);
    if (parts.length <= 2 && words.length <= MAX_WORDS) { overheardTrimmed = false; return message; }
    let out = parts.slice(-2).join(' ').trim();
    const w = out.split(/\s+/);
    if (w.length > MAX_WORDS) out = w.slice(-MAX_WORDS).join(' ');
    overheardTrimmed = true;
    return out;
  }

  let baseText = '';
  let committedTranscript = '';
  let liveInterim = '';

  // Bare-name trigger: "Jeeves" (or a common mis-hearing) only sends the message
  // if it is the last thing said AND nothing more follows for a moment.
  const NAME_STRONG_REGEX = /\b(?:jeeves|jeeve|jeevs|jeves|geeves|geeve)s?[\s.,!?]*$/i;   // rare words: unlikely to be real speech
  const NAME_WEAK_REGEX   = /\b(?:chiefs?|please|jeans|teams|jeeps|jesus|sheaves)[\s.,!?]*$/i;          // ordinary words: demand a longer pause
  const NAME_SILENCE_MS = 1500;
  const NAME_WEAK_SILENCE_MS = 2500;
  let nameTimer = null;
  let nameArmedKey = '';
  function clearNameTimer() {
    if (nameTimer) { clearTimeout(nameTimer); nameTimer = null; }
    nameArmedKey = '';
  }

  function startListening() {
    if (!recognition) return;
    try {
      baseText = inputEl.value ? (inputEl.value.trim() + ' ') : '';
      committedTranscript = '';
      liveInterim = '';
      isRecognitionActive = true;
      isAutoRestart = false;
      recognition.start();
      updateComposerHint();
    } catch (e) {
      /* Recognition may already be running */
    }
  }

  function stopListening() {
    clearNameTimer();
    isRecognitionActive = false;
    baseText = '';
    committedTranscript = '';
    liveInterim = '';
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    if (micBtn) micBtn.classList.remove('listening');
    updateComposerHint();
  }


  if (SpeechRecognition && micBtn) {
    recognition = new SpeechRecognition();
    recognition.continuous = !/iPhone|iPad|iPod/.test(navigator.userAgent);
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    micBtn.addEventListener('click', () => {
      if (attendantMode || micBtn.classList.contains('listening')) {
        endAttendant(false);
      } else {
        startAttendant();
      }
    });

    recognition.onstart = () => {
      micBtn.classList.add('listening');
      isAutoRestart = false;
      updateComposerHint();
    };

    recognition.onend = () => {
      if (isRecognitionActive) {
        if (liveInterim) {
          committedTranscript += liveInterim + ' ';
          liveInterim = '';
        }
        isAutoRestart = true;
        try { recognition.start(); } catch (e) {
          micBtn.classList.remove('listening');
          isRecognitionActive = false;
          updateComposerHint();
        }
      } else {
        micBtn.classList.remove('listening');
        updateComposerHint();
      }
    };

        const TRIGGER_REGEX = /\b(?:what do you think|your thoughts|over to you|take it away|if you please|if you would|thank you),?\s*(?:jeeves|chiefs?|geeves|jeevs|jeans|teams|Jesus|sheaves)s?[\s.,!?]*$/i;

    recognition.onresult = (event) => {
      if (!isRecognitionActive) return;   // ignore late results delivered after stopListening()
      attendantLastHeard = Date.now();
      liveInterim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          committedTranscript += transcript + ' ';
        } else {
          liveInterim = transcript;
        }
      }
      let combined = (baseText + committedTranscript + ' ' + liveInterim).replace(/\s+/g, ' ');

      // Check for stop command
      if (/\b(stop listening|that will be all|thank you jeeves|you may retire)\b/i.test(combined)) {
        endAttendant(true);
        return;
      }

      // Deliberate phrase + name ("over to you, Jeeves"): send instantly, as before.
      if (TRIGGER_REGEX.test(combined)) {
        clearNameTimer();
        combined = combined.replace(TRIGGER_REGEX, '').trim();
        if (attendantMode) combined = prepareOverheard(combined);
        inputEl.value = combined;
        autoResizeInput();
        stopListening();
        sendMessage();
        return;
      }

      // Bare name at the very end: arm a silence timer. Any new speech cancels it.
      const strong = NAME_STRONG_REGEX.test(combined);
      const weak = !strong && NAME_WEAK_REGEX.test(combined);
      if (strong || weak) {
        // Final results often repeat the interim text; don't restart the clock for those.
        const key = combined.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (key !== nameArmedKey) {
          clearNameTimer();
          nameArmedKey = key;
          const stripRe = strong ? NAME_STRONG_REGEX : NAME_WEAK_REGEX;
          const snapshot = combined;
          nameTimer = setTimeout(() => {
            nameTimer = null;
            nameArmedKey = '';
            if (!isRecognitionActive) return;
            let message = snapshot.replace(stripRe, '').trim();
            if (!message) return;   // just the name on its own: nothing to send
            if (attendantMode) message = prepareOverheard(message);
            inputEl.value = message;
            autoResizeInput();
            stopListening();
            sendMessage();
          }, strong ? NAME_SILENCE_MS : NAME_WEAK_SILENCE_MS);
        }
      } else {
        clearNameTimer();
      }

      inputEl.value = combined;
      autoResizeInput();
    };

  } else if (micBtn) {
    micBtn.style.display = 'none';
  }

  // ---------- Conversation switcher & Library ----------
  const archiveOverlay = document.getElementById('archive-overlay');
  const archiveContent = document.getElementById('archive-content');
  const closeArchivesBtn = document.getElementById('close-archives');

  function ensureArchiveTabs() {
    let tabNav = document.getElementById('archive-tab-nav');
    if (!tabNav && archiveOverlay) {
      tabNav = document.createElement('div');
      tabNav.id = 'archive-tab-nav';
      tabNav.className = 'archive-tab-nav';

      tabNav.innerHTML = `
        <button type="button" class="archive-tab-btn ${state.activeArchiveTab === 'archives' ? 'active' : ''}" data-tab="archives">Conversations</button>
        <button type="button" class="archive-tab-btn ${state.activeArchiveTab === 'library' ? 'active' : ''}" data-tab="library">Story Library</button>
        <button type="button" class="archive-tab-btn ${state.activeArchiveTab === 'book' ? 'active' : ''}" data-tab="book">Book of Jeeves</button>
        <button type="button" class="archive-tab-btn ${state.activeArchiveTab === 'recipes' ? 'active' : ''}" data-tab="recipes">Recipe Box</button>
      `;

      if (archiveContent && archiveContent.parentElement) {
        archiveContent.parentElement.insertBefore(tabNav, archiveContent);
      }

      tabNav.querySelectorAll('.archive-tab-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          state.activeArchiveTab = e.currentTarget.dataset.tab;
          tabNav.querySelectorAll('.archive-tab-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.tab === state.activeArchiveTab);
          });
          if (state.activeArchiveTab === 'library') {
            if (isAuthenticated) await pullCloudStories();
            renderLibrary();
          } else if (state.activeArchiveTab === 'book') {
            renderBookOfJeeves();
          } else if (state.activeArchiveTab === 'recipes') {
            renderRecipeBox();
          } else {
            renderArchives();
          }
        });
      });
    } else if (tabNav) {
      tabNav.querySelectorAll('.archive-tab-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === state.activeArchiveTab);
      });
    }
  }

  function deriveRecipeTitle(body, surroundingText = '') {
    const lines = body.split('\n').map(l => l.replace(/^[#*-\s]+/, '').trim()).filter(Boolean);
    const isGeneric = (str) => /^(ingredients|recipe|directions|instructions|yield|servings|prep time|cook time|method|notes)\b/i.test(str);

    // 1. Check if first line inside code block is a genuine title
    if (lines.length > 0 && !isGeneric(lines[0])) {
      const candidate = lines[0].replace(/[:*#]/g, '').trim();
      if (candidate.length >= 3 && candidate.length <= 48) return candidate;
    }

    // 2. Scan preceding prose in the conversation turn for bold header or "recipe for X"
    if (surroundingText) {
      const boldMatch = surroundingText.match(/\*\*([^*]{3,48})\*\*/);
      if (boldMatch && !isGeneric(boldMatch[1].trim())) {
        return boldMatch[1].trim();
      }
      const forMatch = surroundingText.match(/(?:recipe for|preparation of|formula for|how to make)\s+([^\n.:]{3,48})/i);
      if (forMatch && !isGeneric(forMatch[1].trim())) {
        return forMatch[1].trim();
      }
    }

    return 'Culinary Creation';
  }

  function categorizeRecipeText(title = '', text = '') {
    const combined = `${title} ${text}`.toLowerCase();
    if (/\b(cocktail|gin|whiskey|brandy|vodka|rum|liqueur|syrup|garnish|ice|shaker|strain|potion|tonic|bitters|highball)\b/i.test(combined)) return 'beverages';
    if (/\b(dessert|cake|cookie|pastry|pie|sweet|chocolate|vanilla|sugar|custard|tart)\b/i.test(combined)) return 'desserts';
    if (/\b(breakfast|egg|omelet|toast|pancake|waffle|bacon|sausage|muffin|oats)\b/i.test(combined)) return 'breakfast';
    return 'mains';
  }

  function splitNoteIntoLeaves(text, maxLines = 14, maxChars = 700) {
    const rawLines = (text || '').split('\n');
    const pages = [];
    let currentLines = [];
    let currentCharCount = 0;
    rawLines.forEach(line => {
      const estimatedLines = Math.max(1, Math.ceil(line.length / 42));
      if (currentLines.length > 0 && (currentLines.length + estimatedLines > maxLines || currentCharCount + line.length > maxChars)) {
        pages.push(currentLines.join('\n'));
        currentLines = [line];
        currentCharCount = line.length;
      } else {
        currentLines.push(line);
        currentCharCount += line.length + 1;
      }
    });
    if (currentLines.length > 0) pages.push(currentLines.join('\n'));
    return pages.length > 0 ? pages : [text];
  }

  let activeBookFlip = null;


  // Escapes text for display and wraps every occurrence of the search term in <mark>
  function highlightMatches(text, term) {
    text = text || '';
    const t = (term || '').trim();
    if (!t) return escapeHtml(text);
    const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      out += escapeHtml(text.slice(last, m.index))
        + `<mark style="background:#f2d36b; color:inherit; padding:0 1px; border-radius:2px;">${escapeHtml(m[0])}</mark>`;
      last = m.index + m[0].length;
    }
    return out + escapeHtml(text.slice(last));
  }

  function renderBookOfJeeves(searchTerm = '', targetPageIndex = 0) {
    harvestNotesAndRecipes();
    if (!archiveContent) return;
    archiveContent.innerHTML = '';

    const toolbar = document.createElement('div');
    toolbar.className = 'archive-panel-toolbar';
    toolbar.innerHTML = `
      <input type="text" id="search-book" placeholder="Search the Book of Jeeves…" aria-label="Search Book of Jeeves" value="${escapeHtml(searchTerm)}">
      <button id="search-book-btn" class="archive-btn" type="button" title="Search" style="padding:7px 12px;">🔍</button>
    `;
    archiveContent.appendChild(toolbar);

    // Search runs only on Enter or the search button, not on every keystroke
    const bookSearchInput = toolbar.querySelector('#search-book');
    const runBookSearch = () => renderBookOfJeeves(bookSearchInput.value);
    bookSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runBookSearch(); }
    });
    toolbar.querySelector('#search-book-btn').addEventListener('click', runBookSearch);

    const term = searchTerm.toLowerCase().trim();
    const notes = state.bookNotes.filter(n => !term || n.title.toLowerCase().includes(term) || n.text.toLowerCase().includes(term));

    if (!notes.length) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText = 'text-align:center; padding:60px 20px; color:var(--mist); font-family:var(--font-display); font-size:18px;';
      emptyMsg.innerHTML = term
        ? `<em>No distilled wisdom matches "${escapeHtml(searchTerm)}".</em>`
        : `<em>The Book of Jeeves is currently blank, ${escapeHtml(state.honorific)}. Notes provided in copy-blocks will appear here automatically.</em>`;
      archiveContent.appendChild(emptyMsg);
      archiveOverlay.classList.add('open');
      { const found = toolbar.querySelector('#search-book'); if (found) found.focus(); }
      return;
    }

    const flattenedPages = [];
    notes.forEach(note => {
      const leaves = splitNoteIntoLeaves(note.text);
      leaves.forEach((leafText, leafIdx) => {
        flattenedPages.push({ note, leafText, leafIndex: leafIdx, totalLeaves: leaves.length });
      });
    });

    const containerWrap = document.createElement('div');

    containerWrap.className = 'book-container-wrap';

    const bookEl = document.createElement('div');
    bookEl.className = 'jeeves-book';
    bookEl.id = 'book-of-jeeves-flip';

    flattenedPages.forEach((item, idx) => {
      const { note, leafText, leafIndex, totalLeaves } = item;
      const page = document.createElement('div');
      page.className = 'book-page';
      page.dataset.id = note.id;

      const titleDisplay = leafIndex === 0
        ? highlightMatches(note.title, searchTerm)
        : `${highlightMatches(note.title, searchTerm)} <small style="font-size:12px; font-weight:normal; opacity:0.75;">(cont.)</small>`;

      page.innerHTML = `
        <div class="book-page-header">
          <span class="book-page-title">${titleDisplay}</span>
          <button type="button" class="delete-note-btn" title="Discard note" style="background:transparent; border:none; color:var(--claret); cursor:pointer; font-size:13px; padding:0 4px;">✕</button>
        </div>
        <div class="book-page-body">${highlightMatches(leafText, searchTerm)}</div>
        <div class="book-page-footer">
          <span>${new Date(note.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          <button type="button" class="copy-note-btn archive-btn" style="padding:2px 8px; font-size:11px;">Copy All</button>
          <span>Folio ${idx + 1} of ${flattenedPages.length}${totalLeaves > 1 ? ` · [${leafIndex + 1}/${totalLeaves}]` : ''}</span>
        </div>
      `;

      page.querySelector('.copy-note-btn').onclick = (e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(note.text).then(() => {
          e.target.textContent = 'Copied!';
          setTimeout(() => { e.target.textContent = 'Copy'; }, 1500);
        });
      };

      page.querySelector('.delete-note-btn').onclick = (e) => {
        e.stopPropagation();
        if (confirm(`Discard "${note.title}" from the Book of Jeeves, ${state.honorific}?`)) {
          const currentPage = activeBookFlip ? activeBookFlip.getCurrentPageIndex() : idx;
          state.deletedHarvestIds.push(note.id);
          state.bookNotes = state.bookNotes.filter(n => n.id !== note.id);
          try {
            localStorage.setItem(LS_KEY_DELETED_HARVESTS, JSON.stringify(state.deletedHarvestIds));
            localStorage.setItem(LS_KEY_BOOK_NOTES, JSON.stringify(state.bookNotes));
          } catch(err){}
          renderBookOfJeeves(searchTerm, Math.max(0, currentPage - 1));
        }
      };


      bookEl.appendChild(page);
    });

    containerWrap.appendChild(bookEl);
    archiveContent.appendChild(containerWrap);

    // Navigation triggers
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'book-page-nav-btn prev';
    prevBtn.title = 'Previous page';
    prevBtn.innerHTML = '<span class="flip-icon">&#x293E;</span>';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'book-page-nav-btn next';
    nextBtn.title = 'Next page';
    nextBtn.innerHTML = '<span class="flip-icon">&#x293F;</span>';

    containerWrap.appendChild(prevBtn);
    containerWrap.appendChild(nextBtn);

    const isMobile = window.innerWidth <= 640;
    const pageWidth = isMobile ? Math.min(window.innerWidth - 40, 340) : 340;
    const pageHeight = isMobile ? 420 : 460;

    if (window.St && window.St.PageFlip) {
      setTimeout(() => {
        try {
          if (activeBookFlip) activeBookFlip.destroy();
          // When searching, open on the first page that contains the term
          let wantedPage = targetPageIndex;
          if (term && targetPageIndex === 0) {
            const hit = flattenedPages.findIndex(p =>
              p.leafText.toLowerCase().includes(term) ||
              (p.leafIndex === 0 && p.note.title.toLowerCase().includes(term)));
            if (hit > 0) wantedPage = hit;
          }
          const safeStartPage = Math.min(wantedPage, Math.max(0, flattenedPages.length - 1));
          activeBookFlip = new window.St.PageFlip(bookEl, {
            width: pageWidth,
            height: pageHeight,
            size: isMobile ? 'fixed' : 'fixed',
            startPage: safeStartPage,
            showCover: false,
            showPageCorners: false,
            usePortrait: isMobile,
            maxShadowOpacity: 0.2,
            mobileScrollSupport: false
          });

          activeBookFlip.loadFromHTML(bookEl.querySelectorAll('.book-page'));

          prevBtn.onclick = () => activeBookFlip.flipPrev();
          nextBtn.onclick = () => activeBookFlip.flipNext();
        } catch (e) {
          console.warn('Book flip initialization skipped:', e);
        }
      }, 50);
    }

    archiveOverlay.classList.add('open');
  }
  async function inferRecipeTitleWithAI(recipe) {
    if (!recipe || !state.apiKey || (recipe.title && recipe.title !== 'Culinary Creation' && !recipe.title.toLowerCase().startsWith('ingredient'))) return;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.apiKey}`;
      const payload = {
        contents: [{
          role: 'user',
          parts: [{ text: `Provide an elegant, concise 2-to-5 word dish or beverage name for this recipe. Return ONLY the name without markdown, punctuation, or explanations:\n\n${recipe.text.slice(0, 600)}` }]
        }],
        generationConfig: { maxOutputTokens: 20, temperature: 0.2 }
      };
      const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!resp.ok) return;
      const data = await resp.json();
      const aiTitle = (data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? (data.candidates[0].content.parts[0].text != null ? data.candidates[0].content.parts[0].text.trim().replace(/^["']|["']$/g, '') : undefined) : undefined) : undefined) : undefined) : undefined) : undefined);
      if (aiTitle && aiTitle.length > 2) {
        recipe.title = aiTitle;
        recipe.category = categorizeRecipeText(aiTitle, recipe.text);
        pushRecipeToCloud(recipe);
        try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(e){}
        const currentTitleEl = document.querySelector('.recipe-card-title');
        if (currentTitleEl && currentTitleEl.textContent === 'Culinary Creation') {
          currentTitleEl.textContent = aiTitle;
        }
      }
    } catch(err) {
      console.warn('AI recipe titling skipped:', err);
    }
  }

  const ICON_MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;

  const sousChef = {
    active: false,
    awaiting: null, // 'ingredients' | 'instructions'
    stepIdx: -1,
    ingredientIdx: -1,
    steps: [],
    ingredients: [],
    recognition: null
  };

  function stopSousChef() {
    sousChef.active = false;
    if (sousChef.recognition) {
      try { sousChef.recognition.abort(); } catch(e){}
    }
    ttsAudio.pause();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    document.querySelectorAll('.recipe-mic-btn').forEach(btn => {
      btn.classList.remove('listening');
      btn.title = 'Ask Jeeves to guide preparation hands-free';
    });
  }

  const sousChefAcks = { honorific: null, urls: [], idx: 0 };

  function preloadSousChefAcks() {
    const h = state.honorific;
    if (sousChefAcks.honorific === h && sousChefAcks.urls.length) return;
    sousChefAcks.honorific = h;
    sousChefAcks.urls = [];
    sousChefAcks.idx = 0;
    if (getTtsQuota() >= 980000) return;
    [
      `Very good.`,
      `Certainly.`,
      `Right away.`,
      `Yes.`,
      `Indeed.`
    ].forEach(phrase => {
      fetchTtsBlobUrl(sanitizeForSpeech(phrase), 0, 1.0).then(url => {
        if (url && sousChefAcks.honorific === h) sousChefAcks.urls.push(url);
      });
    });
  }

  function playSousChefClip(url) {
    return new Promise((resolve) => {
      ttsAudio.src = url;
      ttsAudio.playbackRate = state.ttsRate || 1.0;
      ttsAudio.onended = resolve;
      ttsAudio.onerror = resolve;
      ttsAudio.play().catch(resolve);
    });
  }

  async function speakSousChef(phrase) {
    if (!phrase) return;
    const wantAck = sousChef.ackPending;
    sousChef.ackPending = false;
    if (sousChef.recognition) {
      try { sousChef.recognition.abort(); } catch(e){}
    }
    ttsAudio.pause();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    unlockAudio();

    const cleanText = sanitizeForSpeech(phrase);
    let playedCloud = false;

    if (getTtsQuota() < 980000) {
      try {
        // Start fetching the real audio straight away, so it loads while the acknowledgement plays
        const audioPromise = fetchTtsBlobUrl(cleanText, 0, 1.0);
        if (wantAck && sousChefAcks.urls.length) {
          const ackUrl = sousChefAcks.urls[sousChefAcks.idx++ % sousChefAcks.urls.length];
          await playSousChefClip(ackUrl);
        }
        const audioUrl = await audioPromise;
        if (audioUrl) {
          await playSousChefClip(audioUrl);
          playedCloud = true;
        }
      } catch (err) {
        console.warn("Sous chef cloud audio encountered a hitch, falling back:", err);
      }
    }

    if (!playedCloud && 'speechSynthesis' in window) {
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(cleanText);
        const voice = getJeevesVoice();
        if (voice) u.voice = voice;
        u.rate = state.ttsRate || 1.0;
        u.pitch = 0.9;
        u.onend = resolve;
        u.onerror = resolve;
        speechSynthesis.speak(u);
      });
    }

    if (sousChef.active) {
      listenSousChef();
    }
  }


  function listenSousChef() {
    if (!sousChef.active) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (sousChef.recognition) {
      try { sousChef.recognition.abort(); } catch(e){}
    }

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    sousChef.recognition = rec;

    rec.onresult = (e) => {
      const text = (e.results[0] != null ? (e.results[0][0] != null ? (e.results[0][0].transcript != null ? e.results[0][0].transcript.trim().toLowerCase() : undefined) : undefined) : undefined) || '';
      handleSousChefCommand(text);
    };

    rec.onerror = () => {
      if (sousChef.active) setTimeout(listenSousChef, 800);
    };

    rec.onend = () => {
      if (sousChef.active && !window.speechSynthesis.speaking) {
        setTimeout(listenSousChef, 400);
      }
    };

    try { rec.start(); } catch(err){}
  }

    function toggleSousChef(recipeText) {
    if (sousChef.active) {
      stopSousChef();
      return;
    }
    const { front, back } = partitionRecipeSides(recipeText);

    // Read every bulleted ingredient line directly, without regex parenthesis filtering
    sousChef.ingredients = front
      .split('\n')
      .map(line => line.replace(/^\s*[-*•]+\s*/, '').trim())
      .filter(line => line.length > 2 && !/^(ingredients|yield|servings|prep time|cook time|notes)[:\s]*$/i.test(line));

    const rawSteps = back
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 3 && !/^(instructions|directions|method|preparation)[:\s]*$/i.test(line));

    const numbered = rawSteps.filter(line => /^\d+\./.test(line));
    sousChef.steps = numbered.length ? numbered : rawSteps;

    sousChef.stepIdx = -1;
    sousChef.ingredientIdx = -1;
    sousChef.awaiting = 'ingredients';
    sousChef.active = true;

    document.querySelectorAll('.recipe-mic-btn').forEach(btn => {
      btn.classList.add('listening');
      btn.title = 'Jeeves is listening — click to dismiss';
    });

    speakSousChef(`At your service in the kitchen, ${state.honorific}. Shall I read you the ingredients?`);
    preloadSousChefAcks();
  }

  function handleSousChefCommand(cmd) {
    if (!cmd) return;

    if (/\b(thank you|stop|cancel|quiet|dismissed|that will be all|that is all|exit|goodbye)\b/i.test(cmd)) {
      stopSousChef();
      speakSousChef(`Very good, ${state.honorific}. I shall leave you to your culinary arts.`);
      return;
    }

    const isAffirmative = /\b(yes|yeah|sure|yep|please|certainly|indeed|read them|do so|go ahead)\b/i.test(cmd);
    const isNegative = /\b(no|nope|nah|skip|pass|later)\b/i.test(cmd);

    // Commands that lead to a wait get a quick spoken acknowledgement first
    sousChef.ackPending = /\b(first step|begin|start|next|forward|previous|go back|repeat|again|ingredients?|instructions?|method|directions?|all steps)\b/i.test(cmd)
      || (!!sousChef.awaiting && (isAffirmative || isNegative));

    // Question 1: "Shall I read you the ingredients?"
    if (sousChef.awaiting === 'ingredients') {
      if (isAffirmative || /\bingredients?\b/i.test(cmd)) {
        sousChef.awaiting = 'instructions';
        if (!sousChef.ingredients.length) {
          speakSousChef(`I find no ingredients listed on this card, ${state.honorific}. Would you like me to read you all the instructions at once now?`);
        } else {
          const list = sousChef.ingredients.join('. ');
          speakSousChef(`The ingredients are: ${list}. Would you like me to read you all the instructions at once now?`);
        }
        return;
      }
      if (isNegative) {
        sousChef.awaiting = 'instructions';
        speakSousChef(`Very well. Would you like me to read you all the instructions at once now?`);
        return;
      }
    }

    // Question 2: "Would you like me to read you all the instructions at once now?"
    if (sousChef.awaiting === 'instructions') {
      if (isAffirmative || /\b(instructions?|method|directions?|all steps)\b/i.test(cmd)) {
        sousChef.awaiting = null;
        if (!sousChef.steps.length) {
          speakSousChef(`I find no method steps listed on the reverse, ${state.honorific}.`);
        } else {
          const allSteps = sousChef.steps.join('. ');
          speakSousChef(`The instructions are as follows: ${allSteps}. Whenever you are ready, you may say "first step" or "next step" to take them one by one.`);
        }
        return;
      }
      if (isNegative || /\b(step by step|one by one)\b/i.test(cmd)) {
        sousChef.awaiting = null;
        speakSousChef(`Understood, ${state.honorific}. Whenever you are ready to begin, simply say "first step".`);
        return;
      }
    }

    // Direct calls at any time
    if (/\bingredients?\b/i.test(cmd)) {
      if (!sousChef.ingredients.length) {
        speakSousChef(`I find no ingredients listed on this card, ${state.honorific}.`);
      } else {
        sousChef.awaiting = 'instructions';
        const list = sousChef.ingredients.join('. ');
        speakSousChef(`The ingredients are: ${list}. Would you like me to read you all the instructions at once now?`);
      }
      return;
    }

    if (/\b(all instructions|instructions?|method|directions?|all steps)\b/i.test(cmd)) {
      sousChef.awaiting = null;
      if (!sousChef.steps.length) {
        speakSousChef(`I find no instructions recorded on the reverse, ${state.honorific}.`);
      } else {
        const allSteps = sousChef.steps.join('. ');
        speakSousChef(`The instructions are: ${allSteps}.`);
      }
      return;
    }

    if (/\b(first step|begin|start)\b/i.test(cmd)) {
      sousChef.awaiting = null;
      if (!sousChef.steps.length) return speakSousChef(`I find no numbered steps on the reverse side, ${state.honorific}.`);
      sousChef.stepIdx = 0;
      speakSousChef(sousChef.steps[0]);
      return;
    }

    if (/\b(next step|next|forward)\b/i.test(cmd)) {
      sousChef.awaiting = null;
      if (!sousChef.steps.length) return speakSousChef(`I find no numbered steps on the reverse side, ${state.honorific}.`);
      if (sousChef.stepIdx < sousChef.steps.length - 1) {
        sousChef.stepIdx++;
        speakSousChef(sousChef.steps[sousChef.stepIdx]);
      } else {
        speakSousChef(`That is the final step, ${state.honorific}. The dish is completed.`);
      }
      return;
    }

    if (/\b(previous step|previous|go back)\b/i.test(cmd)) {
      sousChef.awaiting = null;
      if (!sousChef.steps.length) return speakSousChef(`I find no numbered steps on the reverse side, ${state.honorific}.`);
      if (sousChef.stepIdx > 0) {
        sousChef.stepIdx--;
        speakSousChef(sousChef.steps[sousChef.stepIdx]);
      } else {
        speakSousChef(`We are already at the first step, ${state.honorific}: ${sousChef.steps[0]}`);
      }
      return;
    }

        if (/\b(repeat|again|say that again)\b/i.test(cmd)) {
      const idx = Math.max(0, sousChef.stepIdx);
      speakSousChef(sousChef.steps[idx] || `I have not yet begun reading steps, ${state.honorific}.`);
      return;
    }

    // Ignore ambient conversation silently; the onend listener will keep awaiting instructions
    return;
  }

  function partitionRecipeSides(text = '') {
    const splitRegex = /\b(instructions|directions|method|preparation|to assemble|to prepare)\b[:\n]/i;
    const match = text.search(splitRegex);
    if (match > 30) {
      return { front: text.slice(0, match).trim(), back: text.slice(match).trim() };
    }
    const lines = text.split('\n');
    if (lines.length > 10) {
      const mid = Math.ceil(lines.length / 2);
      return { front: lines.slice(0, mid).join('\n'), back: '(Continued from front)\n\n' + lines.slice(mid).join('\n') };
    }
    return { front: text, back: 'No additional preparation notes recorded.' };
  }

  function renderRecipeSide(text, recipe, searchTerm) {
    const pending = (recipe.proposals || []).filter(p => p.status === 'pending');
    const hits = pending
      .map((p, i) => ({ p, n: i + 1, at: p.find ? text.indexOf(p.find) : -1 }))
      .filter(h => h.at >= 0)
      .sort((a, b) => a.at - b.at);
    let out = '';
    let pos = 0;
    hits.forEach(({ p, n, at }) => {
      if (at < pos) return;
      const end = at + p.find.length;
      out += highlightMatches(text.slice(pos, end), searchTerm)
        + `<sup class="recipe-proposal-sup" data-pid="${escapeHtml(p.id)}" role="button" tabindex="0" title="Proposed change" style="cursor:pointer; color:var(--brass-bright); font-weight:700; margin-left:1px;">${n}</sup>`;
      pos = end;
    });
    return out + highlightMatches(text.slice(pos), searchTerm);
  }

  function openProposalModal(recipe, pid, onDone) {
    const p = (recipe.proposals || []).find(x => x.id === pid);
    if (!p) return;
    let modal = document.getElementById('proposal-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'proposal-modal';
      modal.className = 'modal-overlay';
      document.body.appendChild(modal);
    }
    const box = 'white-space:pre-wrap; padding:8px 10px; border:1px solid var(--hairline); border-radius:6px; font-size:13px; margin:4px 0 12px;';
    modal.innerHTML = `
      <div class="modal" style="max-width:520px;">
        <div class="modal-header">
          <h2>Proposed Change</h2>
          <button class="icon-btn" id="close-proposal-modal" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          ${p.reason ? `<p class="field-help" style="margin-bottom:12px;">${escapeHtml(p.reason)}</p>` : ''}
          <div class="field-help">Currently</div>
          <div style="${box} text-decoration:line-through; opacity:0.75;">${escapeHtml(p.find)}</div>
          <div class="field-help">Proposed</div>
          <div style="${box}">${escapeHtml(p.replace) || '<em>(removed)</em>'}</div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="dismiss-proposal-btn" type="button">Dismiss</button>
          <button class="btn-primary" id="accept-proposal-btn" type="button">Make Permanent</button>
        </div>
      </div>
    `;
    const finish = () => {
      modal.classList.remove('open');
      try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(e){}
      pushRecipeToCloud(recipe);
      onDone();
    };
    const resolve = (target, status) => { target.status = status; target.resolvedAt = Date.now(); };
    modal.querySelector('#close-proposal-modal').onclick = () => modal.classList.remove('open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
    modal.querySelector('#dismiss-proposal-btn').onclick = () => {
      resolve(p, 'dismissed');
      finish();
    };
    modal.querySelector('#accept-proposal-btn').onclick = () => {
      recipe.text = recipe.text.replace(p.find, () => p.replace);
      resolve(p, 'accepted');
      recipe.proposals.forEach(o => {
        if (o.status === 'pending' && !recipe.text.includes(o.find)) resolve(o, 'superseded');
      });
      finish();
    };
    modal.classList.add('open');
  }

  function openRecipeBoxAt(recipeId) {
    state.activeArchiveTab = 'recipes';
    harvestNotesAndRecipes();
    const idx = Math.max(0, state.recipes.findIndex(r => r.id === recipeId));
    renderRecipeBox('', 'all', idx);
  }

  function applyRecipeProposals(jsonStrings, bubble) {
    let added = 0;
    let missed = 0;
    let firstId = null;
    jsonStrings.forEach((raw, i) => {
      try {
        const d = JSON.parse(raw);
        if (!d.find || typeof d.replace !== 'string') { missed++; return; }
        const titled = t => state.recipes.filter(r => (r.title || '').toLowerCase() === t);
        const wanted = String(d.title || '').toLowerCase();
        const focus = state.recipeFocus ? state.recipeFocus.name.toLowerCase() : '';
        let recipe = null, at = null;
        for (const r of [...titled(wanted), ...titled(focus)]) {
          at = locateAnchor(r.text, d.find);
          if (at) { recipe = r; break; }
        }
        if (!recipe) { missed++; return; }
        if (!firstId) firstId = recipe.id;
        if (!recipe.proposals) recipe.proposals = [];
        recipe.proposals.push({ id: 'p_' + Date.now().toString(36) + i, find: recipe.text.slice(at.start, at.end), replace: d.replace, reason: d.reason || '', status: 'pending', created: Date.now() });
        pushRecipeToCloud(recipe);
        added++;
      } catch (e) { missed++; }
    });
    try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(e){}
        if (bubble && (added || missed)) {
      const note = document.createElement('div');
      note.style.cssText = 'font-size:0.8em; margin-top:8px;';
      if (added) {
        const link = document.createElement('a');
        link.href = '#';
        link.className = 'recipe-proposal-link';
        link.setAttribute('role', 'button');
        link.textContent = `✎ ${added} proposed change${added === 1 ? '' : 's'} pencilled onto the card in your Recipe Box.`;
        link.addEventListener('click', (e) => { e.preventDefault(); openRecipeBoxAt(firstId); });
        note.appendChild(link);
      }
      if (missed) note.appendChild(document.createTextNode(` ${missed} could not be matched to the recipe text.`));
      bubble.appendChild(note);
    }
  }

  function proposalSupHtml(p, n) {
    return `<sup style="color:var(--brass-bright);"><a href="#" class="footnote-ref recipe-proposal-sup" data-pid="${escapeHtml(p.id)}" title="Proposed change: tap to review" aria-label="Proposed change ${n}">${n}</a></sup>`;
  }

  function locateAnchor(text, find) {
    if (!find) return null;
    const exact = text.indexOf(find);
    if (exact >= 0) return { start: exact, end: exact + find.length };
    const tokens = find.trim().split(/\s+/).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!tokens.length || !tokens[0]) return null;
    const m = new RegExp(tokens.join('\\s+'), 'i').exec(text);
    return m ? { start: m.index, end: m.index + m[0].length } : null;
  }

  function renderRecipeSides(recipe, frontText, backText, searchTerm) {
    const pending = (recipe.proposals || []).filter(p => p.status === 'pending');
    const sides = [{ text: frontText, hits: [] }, { text: backText, hits: [] }];
    const unplaced = [];
    pending.forEach((p, i) => {
      const n = i + 1;
      for (const side of sides) {
        const at = locateAnchor(side.text, p.find);
        if (at) { side.hits.push({ p, n, at }); return; }
      }
      unplaced.push({ p, n });
    });
    const build = (side) => {
      let out = '';
      let pos = 0;
      side.hits.sort((a, b) => a.at.start - b.at.start).forEach(({ p, n, at }) => {
        if (at.start < pos) { unplaced.push({ p, n }); return; }
        out += highlightMatches(side.text.slice(pos, at.start), searchTerm)
          + '<span class="recipe-proposal-anchor">' + highlightMatches(side.text.slice(at.start, at.end), searchTerm) + '</span>'
          + proposalSupHtml(p, n);
        pos = at.end;
      });
      return out + highlightMatches(side.text.slice(pos), searchTerm);
    };
    const front = build(sides[0]);
    const back = build(sides[1]);
    const strip = unplaced.length
      ? '<div class="recipe-proposal-unplaced">Proposed changes: ' + unplaced.sort((a, b) => a.n - b.n).map(u => proposalSupHtml(u.p, u.n)).join(' ') + '</div>'
      : '';
    return { front: front + strip, back };
  }

  function renderRecipeBox(searchTerm = '', activeCategory = 'all', cardIdx = 0) {
    harvestNotesAndRecipes();
    ensureArchiveTabs();
    if (!archiveContent) return;
    archiveContent.innerHTML = '';

    const toolbar = document.createElement('div');
    toolbar.className = 'archive-panel-toolbar';
    toolbar.innerHTML = `
      <input type="text" id="search-recipes" placeholder="Search culinary recipes & potions…" aria-label="Search Recipe Box" value="${escapeHtml(searchTerm)}">
      <button id="search-recipes-btn" class="archive-btn" type="button" title="Search" style="padding:7px 12px;">🔍</button>
    `;
    archiveContent.appendChild(toolbar);

    // Search runs only on Enter or the search button, not on every keystroke
    const recipeSearchInput = toolbar.querySelector('#search-recipes');
    const runRecipeSearch = () => renderRecipeBox(recipeSearchInput.value, activeCategory, 0);
    recipeSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runRecipeSearch(); }
    });
    toolbar.querySelector('#search-recipes-btn').addEventListener('click', runRecipeSearch);

    const categories = [
      { id: 'all', label: 'All Cards' },
      { id: 'beverages', label: 'Beverages & Potions', short: 'Drink' },
      { id: 'mains', label: 'Mains & Savouries', short: 'Main' },
      { id: 'breakfast', label: 'Breakfast Provisions', short: 'Breakfast' },
      { id: 'desserts', label: 'Sweets & Desserts', short: 'Sweet' }
    ];

    const catBar = document.createElement('div');
    catBar.className = 'recipe-categories';
    categories.forEach(cat => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `recipe-cat-btn ${activeCategory === cat.id ? 'active' : ''}`;
      btn.textContent = cat.label;
      btn.onclick = () => renderRecipeBox(searchTerm, cat.id, 0);
      catBar.appendChild(btn);
    });
    archiveContent.appendChild(catBar);

    const term = searchTerm.toLowerCase().trim();
    const recipes = state.recipes.filter(r => {
      const matchesCat = activeCategory === 'all' || r.category === activeCategory;
      const matchesTerm = !term || r.title.toLowerCase().includes(term) || r.text.toLowerCase().includes(term);
      return matchesCat && matchesTerm;
    });

    if (!recipes.length) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText = 'text-align:center; padding:50px 20px; color:var(--mist); font-family:var(--font-display); font-size:18px;';
      emptyMsg.innerHTML = term || activeCategory !== 'all'
        ? `<em>No recipe cards found under these criteria, ${escapeHtml(state.honorific)}.</em>`
        : `<em>The Recipe Box is currently empty, ${escapeHtml(state.honorific)}. Recipes shared in Culinary Advice mode will be filed here automatically.</em>`;
      archiveContent.appendChild(emptyMsg);
      archiveOverlay.classList.add('open');
      { const found = toolbar.querySelector('#search-recipes'); if (found) found.focus(); }
      return;
    }

        const currentIdx = Math.max(0, Math.min(cardIdx, recipes.length - 1));
    const recipe = recipes[currentIdx];
    if (recipe && (recipe.title === 'Culinary Creation' || recipe.title.toLowerCase().startsWith('ingredient'))) {
      inferRecipeTitleWithAI(recipe);
    }

    const boxWrap = document.createElement('div');
    boxWrap.className = 'recipe-box-wrap';

    // Deck Navigation Controls placed above the card
    const navBar = document.createElement('div');
    navBar.className = 'recipe-deck-nav';
    navBar.style.cssText = 'display:flex; align-items:center; gap:12px; margin-bottom:12px; z-index:5;';
    navBar.innerHTML = `
      <button type="button" class="recipe-nav-btn" id="recipe-prev" ${currentIdx === 0 ? 'disabled' : ''}>← Previous Card</button>
      <span style="font-size:12px; font-weight:600; color:var(--ink);">${currentIdx + 1} / ${recipes.length}</span>
      <button type="button" class="recipe-nav-btn" id="recipe-next" ${currentIdx === recipes.length - 1 ? 'disabled' : ''}>Next Card →</button>`;
    boxWrap.appendChild(navBar);

    const stage = document.createElement('div');
    stage.className = 'recipe-deck-stage';

    const card = document.createElement('div');
    card.className = 'recipe-index-card';

    const catOptions = categories
      .filter(c => c.id !== 'all')
      .map(c => `<option value="${c.id}" ${recipe.category === c.id ? 'selected' : ''}>${c.short}</option>`)
      .join('');

    const { front: frontText, back: backText } = partitionRecipeSides(recipe.text);
    const sides = renderRecipeSides(recipe, frontText, backText, searchTerm);

    card.innerHTML = `
      <!-- FRONT FACE -->
      <div class="recipe-card-face front">
        <button type="button" class="recipe-edge-flip-btn left" aria-label="flip card left">↶</button>
        <button type="button" class="recipe-edge-flip-btn right" aria-label="flip card right">↷</button>
        <div class="recipe-card-top-bar">
          <input type="text" class="recipe-title-input" value="${escapeHtml(recipe.title)}" title="Click to edit title" aria-label="Recipe title">
          <button type="button" class="recipe-mic-btn" title="Ask Jeeves to guide preparation hands-free" aria-label="Sous Chef Assistant">${ICON_MIC}</button>
          <select class="recipe-cat-select" title="Re-categorize dish">${catOptions}</select>
          <button type="button" class="recipe-discard-btn" title="Discard recipe">✕</button>
        </div>
        <div class="recipe-card-body">${sides.front}</div>
        <div class="recipe-card-footer">
          <span>${new Date(recipe.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          <button type="button" class="edit-recipe-btn archive-btn" style="padding:2px 8px; font-size:11px;">Edit Text</button>
          ${(recipe.proposals || []).length ? '<button type="button" class="history-recipe-btn archive-btn" style="padding:2px 8px; font-size:11px;">History</button>' : ''}
          <button type="button" class="copy-recipe-btn archive-btn" style="padding:2px 8px; font-size:11px;">Copy Recipe</button>
          <span>Card ${currentIdx + 1} of ${recipes.length} (Front)</span>
        </div>
      </div>

      <!-- BACK FACE -->
      <div class="recipe-card-face back">
        <button type="button" class="recipe-edge-flip-btn left" aria-label="flip card left">↶</button>
        <button type="button" class="recipe-edge-flip-btn right" aria-label="flip card right">↷</button>
        <div class="recipe-card-top-bar">
          <span style="font-family:var(--font-display); font-size:17px; font-weight:700; color:#2b1708; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${highlightMatches(recipe.title, searchTerm)} <small style="font-size:12px; font-weight:normal; opacity:0.75;">(Method)</small></span>
          <button type="button" class="recipe-mic-btn" title="Ask Jeeves to guide preparation hands-free" aria-label="Sous Chef Assistant">${ICON_MIC}</button>
          <button type="button" class="recipe-discard-btn" title="Discard recipe">✕</button>
        </div>

        <div class="recipe-card-body">${sides.back}</div>
        <div class="recipe-card-footer">
          <span>Card ${currentIdx + 1} of ${recipes.length} (Back)</span>
          <button type="button" class="copy-recipe-btn archive-btn" style="padding:2px 8px; font-size:11px;">Copy Recipe</button>
        </div>
      </div>
    `;

    // Edge Flip Handlers
    card.querySelectorAll('.recipe-edge-flip-btn.left').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        card.classList.remove('flipped-right');
        card.classList.toggle('flipped-left');
      };
    });
    card.querySelectorAll('.recipe-edge-flip-btn.right').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        card.classList.remove('flipped-left');
        card.classList.toggle('flipped-right');
      };
    });

    // Sous Chef Microphone Toggle
    card.querySelectorAll('.recipe-mic-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        toggleSousChef(recipe.text);
      };
    });

    // Save Title Modifications on Edit
    const titleInput = card.querySelector('.recipe-title-input');
    const saveTitle = () => {
      const val = titleInput.value.trim();
      if (val && val !== recipe.title) {
        recipe.title = val;
        pushRecipeToCloud(recipe);
        try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(e){}
      }
    };
    titleInput.addEventListener('blur', saveTitle);
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); titleInput.blur(); }
    });

    // Save Category Modifications on Change
    { const found = card.querySelector('.recipe-cat-select'); if (found) found.addEventListener('change', (e) => {
      recipe.category = e.target.value;
      pushRecipeToCloud(recipe);
      try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(err){}
      renderRecipeBox(searchTerm, activeCategory, currentIdx);
    }); }

    { const found = card.querySelector('.edit-recipe-btn'); if (found) found.addEventListener('click', (e) => {
      e.stopPropagation();
      const face = card.querySelector('.recipe-card-face.front');
      const body = face.querySelector('.recipe-card-body');
      const footer = face.querySelector('.recipe-card-footer');
      const ta = document.createElement('textarea');
      ta.className = 'recipe-text-editor';
      ta.value = recipe.text;
      ta.setAttribute('aria-label', 'Recipe text');
      const bar = face.querySelector('.recipe-card-top-bar');
      const btnH = 30;
      const byFace = face.offsetHeight - (bar ? bar.offsetHeight : 0) - footer.offsetHeight - btnH * 2 - 16;
      const byScreen = window.innerHeight - body.getBoundingClientRect().top - footer.offsetHeight - btnH * 2 - 32;
      const fitH = Math.max(120, Math.min(byFace, byScreen));
      ta.style.cssText = `display:block; width:100%; height:${fitH}px; min-height:0; box-sizing:border-box; resize:none; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; font:inherit; line-height:1.5; padding:8px; background:transparent; color:inherit; border:1px dashed currentColor;`;
      ta.addEventListener('wheel', (ev) => {
        if (ta.scrollHeight <= ta.clientHeight) return;
        ta.scrollTop += ev.deltaY * (ev.deltaMode === 1 ? 16 : 1);
        ev.preventDefault();
        ev.stopPropagation();
      }, { passive: false });
      const scrollBtn = (arrow, label, dir) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'archive-btn';
        b.style.cssText = `display:block; width:100%; height:${btnH}px; padding:0; font-size:11px;`;
        b.innerHTML = `<span aria-hidden="true">${arrow}</span> ${label}`;
        b.onclick = (ev) => { ev.stopPropagation(); ta.scrollBy({ top: dir * Math.max(40, ta.clientHeight * 0.8), behavior: 'smooth' }); };
        return b;
      };
      body.replaceChildren(scrollBtn('▲', 'Scroll up', -1), ta, scrollBtn('▼', 'Scroll down', 1));
      footer.innerHTML = '';
      const mk = (label, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'archive-btn';
        b.style.cssText = 'padding:2px 10px; font-size:11px;';
        b.textContent = label;
        b.onclick = (ev) => { ev.stopPropagation(); fn(); };
        return b;
      };
      footer.append(
        mk('Save', () => {
          const val = ta.value.replace(/\s+$/, '');
          if (val.trim() && val !== recipe.text) {
            recipe.text = val;
            pushRecipeToCloud(recipe);
            try { localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes)); } catch(err){}
          }
          renderRecipeBox(searchTerm, activeCategory, currentIdx);
        }),
        mk('Cancel', () => renderRecipeBox(searchTerm, activeCategory, currentIdx))
      );
      const down = body.lastElementChild;
      const room = Math.min(footer.getBoundingClientRect().top, window.innerHeight - 16) - ta.getBoundingClientRect().top;
      const downCs = getComputedStyle(down);
      ta.style.height = Math.max(100, room - down.offsetHeight - (parseFloat(downCs.marginTop) || 0) - (parseFloat(downCs.marginBottom) || 0) - 8) + 'px';
      ta.focus();
    }); }

    { const found = card.querySelector('.history-recipe-btn'); if (found) found.addEventListener('click', (e) => {
      e.stopPropagation();
      const opener = e.currentTarget;
      const fmt = (ts) => ts ? new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      const label = { accepted: 'Accepted', dismissed: 'Dismissed', superseded: 'Superseded', pending: 'Pending' };
      const rows = [...(recipe.proposals || [])]
        .sort((a, b) => (b.resolvedAt || b.created || 0) - (a.resolvedAt || a.created || 0))
        .map(p => {
          const when = fmt(p.resolvedAt || p.created);
          return `<li style="margin:0 0 14px; padding:0 0 12px; border-bottom:1px solid var(--hairline);">
            <strong>${label[p.status] || escapeHtml(p.status || '')}</strong>${when ? ' · ' + when : ''}
            <div class="field-help" style="margin-top:6px;">Was</div>
            <div style="white-space:pre-wrap; font-size:13px;">${escapeHtml(p.find)}</div>
            <div class="field-help" style="margin-top:6px;">Now</div>
            <div style="white-space:pre-wrap; font-size:13px;">${escapeHtml(p.replace) || '<em>(removed)</em>'}</div>
            ${p.reason ? `<p class="field-help" style="margin:6px 0 0;"><em>${escapeHtml(p.reason)}</em></p>` : ''}
          </li>`;
        }).join('');
      let modal = document.getElementById('history-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'history-modal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Adjustment history');
      modal.innerHTML = `
        <div class="modal" style="max-width:520px;">
          <div class="modal-header">
            <h2>Adjustments: ${escapeHtml(recipe.title)}</h2>
            <button class="icon-btn" id="close-history-modal" type="button" aria-label="Close">✕</button>
          </div>
          <div class="modal-body" style="max-height:60vh; overflow-y:auto;">
            <ul style="list-style:none; margin:0; padding:0;">${rows}</ul>
          </div>
        </div>`;
      const close = () => {
        modal.classList.remove('open');
        document.removeEventListener('keydown', onKey);
        opener.focus();
      };
      const onKey = (ev) => { if (ev.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      modal.onclick = (ev) => { if (ev.target === modal) close(); };
      modal.querySelector('#close-history-modal').onclick = close;
      modal.classList.add('open');
      modal.querySelector('#close-history-modal').focus();
    }); }

    // Copy Handler on Front & Back
    card.querySelectorAll('.copy-recipe-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(recipe.text).then(() => {
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy Recipe'; }, 1500);
        });
      };
    });

    // Discard Handler on Front & Back
    card.querySelectorAll('.recipe-discard-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (confirm(`Discard "${recipe.title}" from the Recipe Box, ${state.honorific}?`)) {
          state.deletedHarvestIds.push(recipe.id);
          deleteRecipeFromCloud(recipe.id);
          state.recipes = state.recipes.filter(r => r.id !== recipe.id);
          try {
            localStorage.setItem(LS_KEY_DELETED_HARVESTS, JSON.stringify(state.deletedHarvestIds));
            localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes));
          } catch(err){}
          renderRecipeBox(searchTerm, activeCategory, Math.max(0, currentIdx - 1));
        }
      };
    });

    card.querySelector('.copy-recipe-btn').onclick = (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(recipe.text).then(() => {
        e.target.textContent = 'Copied!';
        setTimeout(() => { e.target.textContent = 'Copy Recipe'; }, 1500);
      });
    };

    card.querySelector('.recipe-discard-btn').onclick = (e) => {
      e.stopPropagation();
      if (confirm(`Discard "${recipe.title}" from the Recipe Box, ${state.honorific}?`)) {
        state.deletedHarvestIds.push(recipe.id);
        state.recipes = state.recipes.filter(r => r.id !== recipe.id);
        try {
          localStorage.setItem(LS_KEY_DELETED_HARVESTS, JSON.stringify(state.deletedHarvestIds));
          localStorage.setItem(LS_KEY_RECIPES, JSON.stringify(state.recipes));
        } catch(err){}
        renderRecipeBox(searchTerm, activeCategory, Math.max(0, currentIdx - 1));
      }
    };

    card.addEventListener('click', (e) => {
      const sup = e.target.closest('.recipe-proposal-sup');
      if (!sup) return;
      e.preventDefault();
      e.stopPropagation();
      openProposalModal(recipe, sup.dataset.pid, () => renderRecipeBox(searchTerm, activeCategory, currentIdx));
    });
    card.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('recipe-proposal-sup')) {
        e.preventDefault();
        e.target.click();
      }
    });

    stage.appendChild(card);
    boxWrap.appendChild(stage);

    { const found = navBar.querySelector('#recipe-prev'); if (found) found.addEventListener('click', () => {
      stopSousChef();
      if (currentIdx > 0) {
        card.style.transform = 'translateX(-40px) rotate(-4deg)';
        card.style.opacity = '0';
        setTimeout(() => renderRecipeBox(searchTerm, activeCategory, currentIdx - 1), 180);
      }
    }); }

    { const found = navBar.querySelector('#recipe-next'); if (found) found.addEventListener('click', () => {
      stopSousChef();
      if (currentIdx < recipes.length - 1) {
        card.style.transform = 'translateX(40px) rotate(4deg)';
        card.style.opacity = '0';
        setTimeout(() => renderRecipeBox(searchTerm, activeCategory, currentIdx + 1), 180);
      }
    }); }

    archiveContent.appendChild(boxWrap);

    archiveOverlay.classList.add('open');

  }

  async function preloadStoryText(story) {
    if (!story) return '';
    const override = state.storyOverrides && state.storyOverrides[story.id];
    if (override) {
      state.storyTextCache.set(story.id, override);
      return override;
    }
    if (story.rawLit) {
      state.storyTextCache.set(story.id, story.rawLit);
      return story.rawLit;
    }
    if (state.storyTextCache.has(story.id)) return state.storyTextCache.get(story.id);
    return '';
  }

  async function parseStoryToLit(rawText, title, personal) {
    const paragraphs = rawText.split(/\n+/).filter(p => p.trim());
    const chunks = [];
    let current = '';
    let words = 0;
    for (const p of paragraphs) {
      const w = p.split(/\s+/).length;
      if (current && words + w > 1500) {
        chunks.push(current);
        current = p;
        words = w;
      } else {
        current = current ? current + '\n' + p : p;
        words += w;
      }
    }
    if (current) chunks.push(current);

    const narr = personal ? '[Narrator]' : '[Bertie]';
    const url = `https://generativelanguage.googleapis.com/v1beta/${getModelForConvoType('general')}:generateContent?key=${encodeURIComponent(getKeyForConvoType('general'))}`;
    const out = [];
    for (const chunk of chunks) {
      const prompt = `Convert the following ${personal ? 'story excerpt' : 'public domain P.G. Wodehouse story excerpt'} into proprietary line-by-line format where every single sentence or sentence clause is prefixed with [Speaker Name].
Rules:
1. Retain ALL original prose without omitting or summarizing any text.
2. Tag narrator prose as ${narr}${personal ? '' : ' (or the appropriate narrator)'}.
3. Tag spoken dialogue with the character speaking (e.g. ${personal ? '[Henry Maxwell], [Rachel Winslow]' : '[Jeeves], [Aunt Agatha], [Bingo]'}), using each character's full name consistently every time, never a title or pronoun.
4. Each entry must be on a new line: [Speaker] Text.
5. Never let one line mix quoted dialogue with its narrative attribution tag (e.g. "said Jeeves with a sniff"). Split such sentences into two consecutive lines: the quoted words tagged to the speaking character, and the "said/replied/muttered ..." attribution tagged to the narrator.
   Example — wrong: [Jeeves] "Very good, sir," said Jeeves with a sniff.
   Example — right:
   [Jeeves] "Very good, sir,"
   ${narr} said Jeeves with a sniff.

Story Excerpt:
${chunk}`;
      let resp;
      for (let attempt = 0; attempt < 4; attempt++) {
        resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 }
          })
        });
        if (resp.status !== 429 && resp.status !== 503) break;
        await new Promise(r => setTimeout(r, 4000 * (attempt + 1)));
      }
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error((err != null ? (err.error != null ? err.error.message : undefined) : undefined) || `Parsing error ${resp.status}`);
      }
      const data = await resp.json();
      out.push(((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? data.candidates[0].content.parts[0].text : undefined) : undefined) : undefined) : undefined) : undefined) || '').trim());
    }
    return out.join('\n');
  }

  async function reviewLitLines(lines) {
    const model = getModelForConvoType('general');
    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${encodeURIComponent(state.apiKey)}`;
    const numbered = lines.map((l, i) => `${i + 1}. [${l.speaker}] ${l.text}`).join('\n');
    const prompt = `You are proofreading a script converted from a P.G. Wodehouse story into "[Speaker] Text" lines. Bertie is the narrator: narration and dialogue attribution tags (e.g. "said Jeeves with a sniff") belong to [Bertie], while quoted speech belongs to the character speaking.
Find lines whose speaker is probably wrong: attribution tags stuck onto a character's dialogue, quoted speech tagged to the narrator when it clearly belongs to someone else, narration tagged to a character, two speakers' words merged into one line, or the wrong character credited.
Return ONLY a JSON array of objects like {"line": 12, "reason": "short explanation"}. Include only genuinely suspicious lines, at most 30. Return [] if there are none.

Script:
${numbered}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      })
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error((err != null ? (err.error != null ? err.error.message : undefined) : undefined) || `Review error ${resp.status}`);
    }
    const data = await resp.json();
    const raw = ((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? data.candidates[0].content.parts[0].text : undefined) : undefined) : undefined) : undefined) : undefined) || '[]').replace(/```json|```/g, '').trim();
    const flags = JSON.parse(raw);
    return Array.isArray(flags) ? flags : [];
  }
    async function findLinesForCharacter(lines, name) {
    const model = getModelForConvoType('general');
    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${encodeURIComponent(state.apiKey)}`;
    const numbered = lines.map((l, i) => `${i + 1}. [${l.speaker}] ${l.text}`).join('\n');
    const prompt = `Below is a script converted from a P.G. Wodehouse story into "[Speaker] Text" lines. Bertie is the narrator. A new character, "${name}", has just been added, but some of her or his spoken dialogue is probably still tagged to another speaker.
Find every line of quoted speech that is actually spoken by ${name} but is currently tagged to a different speaker. Do NOT include narration or attribution tags (like "said ${name}"), which stay with the narrator, and do not include lines already tagged [${name}].
Return ONLY a JSON array of objects like {"line": 12, "reason": "short explanation"}. Return [] if there are none.

Script:
${numbered}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      })
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error((err != null ? (err.error != null ? err.error.message : undefined) : undefined) || `Scan error ${resp.status}`);
    }
    const data = await resp.json();
    const raw = ((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? data.candidates[0].content.parts[0].text : undefined) : undefined) : undefined) : undefined) : undefined) || '[]').replace(/```json|```/g, '').trim();
    const found = JSON.parse(raw);
    return Array.isArray(found) ? found : [];
  }
  function downloadLitFile(title, text) {
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName = (title || 'story').replace(/[^a-z0-9\-_ ]+/gi, '').trim().replace(/\s+/g, '_') || 'story';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.lit`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openStoryReviewModal(title, initialLit, onSave, knownCharacters) {
    let modal = document.getElementById('review-story-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'review-story-modal';
      modal.className = 'modal-overlay';
      document.body.appendChild(modal);
    }

    const lines = initialLit.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const parsedLines = lines.map(line => {
      const match = line.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
      return match ? { speaker: match[1].trim(), text: match[2].trim() } : { speaker: 'Bertie', text: line };
    });

    const speakers = Array.from(new Set([...(knownCharacters || []), ...parsedLines.map(p => p.speaker), 'Bertie', 'Jeeves']));

    modal.innerHTML = `
      <div class="modal" style="max-width: 680px; height: 85vh; display:flex; flex-direction:column;">
        <div class="modal-header">
          <h2>Review Script: ${escapeHtml(title)}</h2>
          <button class="icon-btn" id="close-review-modal" aria-label="Close">✕</button>
        </div>
        <div class="modal-body" style="flex:1; overflow-y:auto; padding-right:6px;">
          <p class="field-help" style="margin-bottom:12px;">Verify and refine the character assignments before saving to your library.</p>
          <div style="display:flex; gap:6px; margin-bottom:12px;">
            <input type="text" id="new-character-input" placeholder="Add a character (e.g. Florence)" style="flex:1; font-size:12px; padding:6px 8px; background:var(--ink-panel-2); color:var(--parchment); border:1px solid var(--hairline); border-radius:6px;">
            <button class="btn-secondary" id="add-character-btn" type="button" style="padding:6px 12px; font-size:12px;">+ Add</button>
            <button class="btn-secondary" id="ai-review-btn" type="button" style="padding:6px 12px; font-size:12px;">🔍 AI Review</button>
          </div>
          <div id="ai-review-status" class="field-help" style="margin-bottom:8px;"></div>
          
          <div id="review-lines-container" style="display:flex; flex-direction:column; gap:8px;"></div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="cancel-review-btn" type="button">Cancel</button>
          <button class="btn-primary" id="save-reviewed-story-btn" type="button">Save to Library</button>
        </div>
      </div>
    `;

    function fitTextarea(t) {
      t.style.height = 'auto';
      t.style.height = t.scrollHeight + 'px';
    }

    function buildReviewRow(speaker, text) {
      const row = document.createElement('div');
      row.className = 'review-row';

      const select = document.createElement('select');
      select.className = 'review-speaker-select';
      speakers.forEach(spk => {
        const opt = document.createElement('option');
        opt.value = spk;
        opt.textContent = spk;
        if (spk.toLowerCase() === speaker.toLowerCase()) opt.selected = true;
        select.appendChild(opt);
      });

      const input = document.createElement('textarea');
      input.rows = 1;
      input.value = text;
      input.className = 'review-line-text';
      input.oninput = () => fitTextarea(input);

      const actions = document.createElement('div');
      actions.className = 'review-row-actions';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'review-action-btn';
      delBtn.textContent = '✕';
      delBtn.title = 'Delete this line';
      delBtn.onclick = () => row.remove();

      const splitBtn = document.createElement('button');
      splitBtn.type = 'button';
      splitBtn.className = 'review-action-btn';
      splitBtn.textContent = '✂';
      splitBtn.title = 'Split at cursor — carve off a misattributed narrator tag';
      splitBtn.onclick = () => {
        const pos = input.selectionStart;
        const before = input.value.slice(0, pos).trim();
        const after = input.value.slice(pos).trim();
        if (!before || !after) return;
        input.value = before;
        const newRow = buildReviewRow('Bertie', after);
        row.after(newRow);
        fitTextarea(input);
        fitTextarea(newRow.querySelector('textarea'));
      };

      actions.appendChild(delBtn);
      actions.appendChild(splitBtn);

      row.appendChild(select);
      row.appendChild(input);
      row.appendChild(actions);
      return row;
    }

    const container = modal.querySelector('#review-lines-container');
    parsedLines.forEach(item => container.appendChild(buildReviewRow(item.speaker, item.text)));

    function addCharacterOption(name) {
      name = (name || '').trim();
      if (!name || speakers.some(s => s.toLowerCase() === name.toLowerCase())) return null;
      speakers.push(name);
      if (!personal && !state.voiceProfiles[name]) {
        state.voiceProfiles[name] = { pitch: 0, rate: 1.0, browserPitch: 1.0 };
        localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles));
        pushVoiceProfilesToCloud();
        inferVoiceProfilesForCharacters([name]).then(tuned => {
          if (tuned && tuned[name]) {
            state.voiceProfiles[name] = {
              pitch: typeof tuned[name].pitch === 'number' ? tuned[name].pitch : 0,
              rate: typeof tuned[name].rate === 'number' ? tuned[name].rate : 1.0,
              browserPitch: typeof tuned[name].browserPitch === 'number' ? tuned[name].browserPitch : 1.0
            };
            try { localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles)); } catch(e){}
            pushVoiceProfilesToCloud();
          }
        }).catch(err => console.warn('Auto-tuning voice skipped:', err));
      }
      container.querySelectorAll('select').forEach(sel => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        sel.appendChild(opt);
      });
      return name;
    }

    async function reassignToCharacter(name) {
      const status = modal.querySelector('#ai-review-status');
      const rows = Array.from(container.children);
      const current = rows.map(r => ({ speaker: r.querySelector('select').value, text: r.querySelector('textarea').value.trim() }));
      status.textContent = `Scanning for ${name}'s lines…`;
      try {
        const found = await findLinesForCharacter(current, name);
        let first = null, count = 0;
        found.forEach(f => {
          const row = rows[Number(f.line) - 1];
          if (!row) return;
          const select = row.querySelector('select');
          const oldSpeaker = select.value;
          if (oldSpeaker === name) return;
          select.value = name;
          row.style.borderColor = '#e0b45a';
          { const found = row.querySelector('.flag-note'); if (found) found.remove(); }
          const note = document.createElement('div');
          note.className = 'flag-note';
          note.style.cssText = 'flex-basis:100%; font-size:11px; color:#e0b45a;';
          note.textContent = `↪ Moved from ${oldSpeaker} to ${name} — ${f.reason || 'check this line'}`;
          row.appendChild(note);
          first = first || row;
          count++;
        });
        status.textContent = count ? `${count} line(s) reassigned to ${name} — check the highlighted rows.` : `No lines found for ${name}.`;
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (err) {
        status.textContent = 'Scan failed: ' + err.message;
      }
    }

    modal.querySelector('#add-character-btn').onclick = async () => {
      const input = modal.querySelector('#new-character-input');
      const added = addCharacterOption(input.value);
      input.value = '';
      input.focus();
      if (added && confirm(`Scan the script for lines that belong to ${added}?`)) await reassignToCharacter(added);
    };
    modal.querySelector('#new-character-input').onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); modal.querySelector('#add-character-btn').click(); }
    };

        modal.querySelector('#ai-review-btn').onclick = async () => {
      const btn = modal.querySelector('#ai-review-btn');
      const status = modal.querySelector('#ai-review-status');
      const rows = Array.from(container.children);
      rows.forEach(r => { r.style.borderColor = 'var(--hairline)'; { const found = r.querySelector('.flag-note'); if (found) found.remove(); } });
      const current = rows.map(r => ({ speaker: r.querySelector('select').value, text: r.querySelector('textarea').value.trim() }));
      btn.disabled = true;
      status.textContent = 'Reviewing…';
      try {
        const flags = await reviewLitLines(current);
        let first = null, count = 0;
        flags.forEach(f => {
          const row = rows[Number(f.line) - 1];
          if (!row) return;
          row.style.borderColor = '#e0b45a';
          const note = document.createElement('div');
          note.className = 'flag-note';
          note.style.cssText = 'flex-basis:100%; font-size:11px; color:#e0b45a;';
          note.textContent = '⚠ ' + (f.reason || 'Check this line');
          row.appendChild(note);
          first = first || row;
          count++;
        });
        status.textContent = count ? `${count} line(s) flagged — check the highlighted rows.` : 'No problems found.';
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (err) {
        status.textContent = 'Review failed: ' + err.message;
      }
      btn.disabled = false;
    };
    modal.querySelector('#close-review-modal').onclick = () => modal.classList.remove('open');
    modal.querySelector('#cancel-review-btn').onclick = () => modal.classList.remove('open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };

    modal.querySelector('#save-reviewed-story-btn').onclick = () => {
      const rows = container.children;
      const resultLines = [];
      for (let r of rows) {
        const spk = r.querySelector('select').value;
        const txt = r.querySelector('textarea').value.trim();
        if (txt) resultLines.push(`[${spk}] ${txt}`);
      }
      modal.classList.remove('open');
      onSave(resultLines.join('\n'), speakers);
    };

    modal.classList.add('open');
    container.querySelectorAll('textarea').forEach(fitTextarea);
  }

  async function inferVoiceProfilesForCharacters(characterNames) {
    if (!characterNames || !characterNames.length || !state.apiKey) return {};
    const samples = {};
    characterNames.forEach(c => { samples[c] = []; });

    const allTexts = [];
    (state.customStories || []).forEach(s => {
      const txt = state.storyTextCache.get(s.id) || s.rawLit || state.storyOverrides[s.id];
      if (txt) allTexts.push(txt);
    });
    for (const [id, txt] of state.storyTextCache.entries()) {
      if (txt && !allTexts.includes(txt)) allTexts.push(txt);
    }

    allTexts.forEach(txt => {
      const lines = txt.split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
        if (m) {
          const spk = m[1].trim();
          if (samples[spk] && samples[spk].length < 3 && m[2].trim()) {
            samples[spk].push(m[2].trim());
          }
        }
      }
    });

    const charList = characterNames.map(c => {
      const q = samples[c] && samples[c].length ? ` (sample lines: "${samples[c].join('" / "')}")` : '';
      return `- ${c}${q}`;
    }).join('\n');

    const prompt = `You are a vocal director in the world of P.G. Wodehouse. Jeeves reads all stories, modulating his tone for each character according to strict pitch standards:
    - Female characters: MUST have pitch set in the range of +10.0 to +20.0 semitones (e.g., imposing aunts like Agatha at +10 to +14; youthful ladies like Florence or Aline at +15 to +20). Set browserPitch between 1.35 and 1.85.
    - Male characters: MUST have pitch set in the range of -10.0 to +10.0 semitones (e.g., grave uncles, magistrates, or doctors from -10.0 to -2.0; Bertie and excitable companions like Bingo or Sippy from +1.0 to +8.0). Set browserPitch between 0.70 and 1.20. Jeeves remains at 0.
    - rate: calibrate according to temperament (0.88 for pompous/ponderous speech up to 1.15 for excitable/youthful speech). Baseline is 1.0.

    Characters:
    ${charList}

    Return ONLY a JSON object mapping each character name to { "pitch": number, "rate": number, "browserPitch": number }.`;

    const model = getModelForConvoType('general');
    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${encodeURIComponent(state.apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error((err != null ? (err.error != null ? err.error.message : undefined) : undefined) || `Voice profiling error ${resp.status}`);
    }
    const data = await resp.json();
    const raw = ((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? data.candidates[0].content.parts[0].text : undefined) : undefined) : undefined) : undefined) : undefined) || '{}').replace(/```json|```/g, '').trim();
    return JSON.parse(raw);
  }

  function openVoiceSettingsModal() {
    let modal = document.getElementById('voice-settings-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'voice-settings-modal';
      modal.className = 'modal-overlay';
      document.body.appendChild(modal);
    }

    const names = Object.keys(state.voiceProfiles).sort((a, b) => {
      if (a === 'Jeeves') return -1;
      if (b === 'Jeeves') return 1;
      return a.localeCompare(b);
    });

    const rowsHtml = names.map(name => {
      const p = state.voiceProfiles[name];
      const pitch = typeof p.pitch === 'number' ? p.pitch : 0;
      const rate = typeof p.rate === 'number' ? p.rate : 1.0;
      return `
        <div class="voice-row" data-name="${escapeHtml(name)}">
          <div class="voice-row-header">
            <strong>${escapeHtml(name)}</strong>
            <button type="button" class="test-voice-btn archive-btn">▶ Test</button>
          </div>
          <label class="voice-slider-row">
            Pitch
            <input type="range" class="pitch-slider" min="-20" max="20" step="0.5" value="${pitch}">
            <span class="pitch-val voice-val">${pitch}</span>
          </label>
          <label class="voice-slider-row">
            Rate
            <input type="range" class="rate-slider" min="0.5" max="2.0" step="0.05" value="${rate}">
            <span class="rate-val voice-val">${rate.toFixed(2)}</span>
          </label>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h2>Character Voices</h2>
          <button class="icon-btn" id="close-voice-modal" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          <p class="voice-modal-intro">Pitch and rate are applied on top of Jeeves' own voice, so every character is still recognizably read by him. Bigger jumps sound less natural — small nudges usually work best.</p>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:8px;">
            <button type="button" class="btn-secondary" id="auto-tune-voices-btn" style="padding:6px 12px; font-size:12px;">✨ Auto-Tune Voices with AI</button>
            <span id="auto-tune-status" style="font-size:11px; color:var(--brass-bright); font-style:italic;"></span>
          </div>
          <div id="voice-rows">${rowsHtml}</div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="cancel-voice-modal" type="button">Cancel</button>
          <button class="btn-primary" id="save-voice-modal" type="button">Save Voices</button>
        </div>
      </div>
    `;

    { const found = modal.querySelector('#auto-tune-voices-btn'); if (found) found.addEventListener('click', async () => {
      const btn = modal.querySelector('#auto-tune-voices-btn');
      const status = modal.querySelector('#auto-tune-status');
      const targetNames = names.filter(n => n !== 'Jeeves');
      if (!targetNames.length) return;
      btn.disabled = true;
      status.textContent = 'Analyzing characters…';
      try {
        const tuned = await inferVoiceProfilesForCharacters(targetNames);
        let count = 0;
        for (const [charName, prof] of Object.entries(tuned)) {
          if (!prof) continue;
          state.voiceProfiles[charName] = {
            pitch: typeof prof.pitch === 'number' ? prof.pitch : 0,
            rate: typeof prof.rate === 'number' ? prof.rate : 1.0,
            browserPitch: typeof prof.browserPitch === 'number' ? prof.browserPitch : 1.0
          };
          const row = modal.querySelector(`.voice-row[data-name="${CSS.escape(charName)}"]`);
          if (row) {
            const pSlider = row.querySelector('.pitch-slider');
            const rSlider = row.querySelector('.rate-slider');
            const pVal = row.querySelector('.pitch-val');
            const rVal = row.querySelector('.rate-val');
            if (pSlider) { pSlider.value = state.voiceProfiles[charName].pitch; pVal.textContent = pSlider.value; }
            if (rSlider) { rSlider.value = state.voiceProfiles[charName].rate; rVal.textContent = parseFloat(rSlider.value).toFixed(2); }
          }
          count++;
        }
        try { localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles)); } catch(e){}
        pushVoiceProfilesToCloud();
        status.textContent = `Updated ${count} voice${count === 1 ? '' : 's'}.`;
      } catch (err) {
        status.textContent = 'Auto-tuning failed: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    }); }

    modal.querySelectorAll('.voice-row').forEach(row => {
      const pitchSlider = row.querySelector('.pitch-slider');
      const rateSlider = row.querySelector('.rate-slider');
      const pitchVal = row.querySelector('.pitch-val');
      const rateVal = row.querySelector('.rate-val');

      pitchSlider.addEventListener('input', () => { pitchVal.textContent = pitchSlider.value; });
      rateSlider.addEventListener('input', () => { rateVal.textContent = parseFloat(rateSlider.value).toFixed(2); });

      row.querySelector('.test-voice-btn').addEventListener('click', async (e) => {
        unlockAudio();
        const btn = e.currentTarget;
        const name = row.dataset.name;
        const originalLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = '…';
        const sample = name === 'Jeeves'
          ? 'Very good, sir. I shall attend to it directly.'
          : `Good heavens, this is how ${name} shall sound.`;
        try {
          const url = await fetchTtsBlobUrl(sample, parseFloat(pitchSlider.value), parseFloat(rateSlider.value));
          if (url) {
            await new Promise(resolve => {
              ttsAudio.src = url;
              ttsAudio.playbackRate = state.ttsRate || 1.0;
              ttsAudio.onended = resolve;
              ttsAudio.onerror = resolve;
              ttsAudio.play().catch(resolve);
            });
          }
        } catch (err) {
          console.warn('Voice test failed:', err);
        } finally {
          btn.disabled = false;
          btn.textContent = originalLabel;
        }
      });
    });

    modal.querySelector('#close-voice-modal').onclick = () => modal.classList.remove('open');
    modal.querySelector('#cancel-voice-modal').onclick = () => modal.classList.remove('open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };

    modal.querySelector('#save-voice-modal').onclick = () => {
      modal.querySelectorAll('.voice-row').forEach(row => {
        const name = row.dataset.name;
        const pitch = parseFloat(row.querySelector('.pitch-slider').value);
        const rate = parseFloat(row.querySelector('.rate-slider').value);
        state.voiceProfiles[name] = {
          ...state.voiceProfiles[name],
          pitch,
          rate
        };
      });
      try { localStorage.setItem(LS_KEY_VOICE_PROFILES, JSON.stringify(state.voiceProfiles)); } catch(e){}
      pushVoiceProfilesToCloud();
      modal.classList.remove('open');
    };

    modal.classList.add('open');
  }

  function openAddStoryModal() {
    let modal = document.getElementById('story-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'story-modal';
      modal.className = 'modal-overlay';
      modal.innerHTML = `
        <div class="modal" style="max-width: 580px;">
          <div class="modal-header">
            <h2>Add Story to Library</h2>
            <button class="icon-btn" id="close-story-modal" aria-label="Close">✕</button>
          </div>
          <div class="modal-body">
            <div class="field">
              <label for="story-title-input">Story Title</label>
              <input type="text" id="story-title-input" placeholder="e.g. The Inimitable Jeeves - Chapter 1">
            </div>
            <div class="field">
              <label for="story-file-upload">Upload Text File (.txt / .lit)</label>
              <input type="file" id="story-file-upload" accept=".txt,.lit" style="margin-bottom:8px;">
            </div>
            <div class="field">
              <label style="display:flex; align-items:center; gap:8px;">
                <input type="checkbox" id="story-private-toggle"> 
                Personal Story (Private to my account)
              </label>
              <p class="field-help">If unchecked, the story is considered a "Jeeves Story" and will be available to all.</p>
            </div>
            <div class="field" id="story-author-field" style="display:none;">
              <label for="story-author-input">Author</label>
              <input type="text" id="story-author-input" placeholder="e.g. Your name, or whoever wrote it">
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="story-text-input">Or Paste Story Prose</label>
              <textarea id="story-text-input" rows="8" style="width:100%; background:var(--ink-deep); border:1px solid var(--hairline); color:var(--parchment); border-radius:8px; padding:10px; font-family:var(--font-ui); font-size:13px; resize:vertical;" placeholder="Paste original story text here..."></textarea>
            </div>
            <div id="story-parse-status" style="margin-top:10px; font-size:12px; color:var(--brass-bright); font-style:italic;"></div>
          </div>
          <div class="modal-footer">
            <button class="btn-primary" id="save-story-btn" type="button">Parse & Add to Library</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.querySelector('#close-story-modal').onclick = () => modal.classList.remove('open');
      modal.querySelector('#story-private-toggle').onchange = (e) => {
        modal.querySelector('#story-author-field').style.display = e.target.checked ? 'block' : 'none';
      };
      modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };

      modal.querySelector('#story-file-upload').onchange = (e) => {
        const file = (e.target.files != null ? e.target.files[0] : undefined);
        if (file) {
          const reader = new FileReader();
          reader.onload = (evt) => {
            modal.querySelector('#story-text-input').value = evt.target.result;
            if (!modal.querySelector('#story-title-input').value) {
              modal.querySelector('#story-title-input').value = file.name.replace(/\.[^/.]+$/, '');
            }
          };
          reader.readAsText(file);
        }
      };

      modal.querySelector('#save-story-btn').onclick = async () => {
        const title = modal.querySelector('#story-title-input').value.trim();
        const raw = modal.querySelector('#story-text-input').value.trim();
        const statusEl = modal.querySelector('#story-parse-status');
        const saveBtn = modal.querySelector('#save-story-btn');

        if (!title || !raw) {
          alert('Please provide both a title and story text, Sir.');
          return;
        }

        saveBtn.disabled = true;
        statusEl.textContent = 'Jeeves is organizing the dialogue and narrative prose…';

        try {
          const isPrivate = modal.querySelector('#story-private-toggle').checked;
          const storyObj = {
            id: 'custom-' + Date.now(),
            title: title,
            author: isPrivate ? modal.querySelector('#story-author-input').value.trim() : '',
            createdAt: Date.now(),
            isPrivate: isPrivate,
            chapters: []
          };
          const tagged = /^\s*\[[^\]]+\]/m.test(raw);
          const parts = splitIntoChapters(raw);
          for (let i = 0; i < parts.length; i++) {
            statusEl.textContent = `Jeeves is organizing the prose… chapter ${i + 1} of ${parts.length}`;
            const lit = tagged ? parts[i].text : await parseStoryToLit(parts[i].text, title, isPrivate);
            await chapterStore.set(`${storyObj.id}:${i}`, lit);
            storyObj.chapters.push({ title: parts[i].title, lines: lit.split(/\r?\n/).filter(l => l.trim()).length });
          }
          if (isPrivate) {
            statusEl.textContent = 'Casting voices…';
            await ensureStoryCast(storyObj).catch(err => console.warn('Voice casting skipped:', err));
          }
          state.customStories.push(storyObj);
          saveCustomStories();
          pushChapteredStoryToCloud(storyObj);
          modal.classList.remove('open');
          modal.querySelector('#story-title-input').value = '';
          modal.querySelector('#story-text-input').value = '';
          modal.querySelector('#story-author-input').value = '';
          statusEl.textContent = '';
          renderLibrary();
        } catch (err) {
          console.error(err);
          alert('A difficulty occurred during parsing: ' + err.message);
          statusEl.textContent = '';
        } finally {
          saveBtn.disabled = false;
        }
      };
    }
    modal.classList.add('open');
  }

  const chapterStore = {
    db: null,
    async open() {
      if (this.db) return this.db;
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('jeeves_chapters', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('chapters');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this.db;
    },
    async run(mode, action) {
      try {
        const db = await this.open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('chapters', mode);
          const req = action(tx.objectStore('chapters'));
          tx.oncomplete = () => resolve(req ? req.result : undefined);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } catch (err) {
        console.warn('Chapter store difficulty:', err);
        return undefined;
      }
    },
    get(key) { return this.run('readonly', s => s.get(key)).then(v => v || ''); },
    getAll() { return this.run('readonly', s => s.getAll()).then(v => v || []); },
    set(key, text) { return this.run('readwrite', s => s.put(text, key)); },
    remove(key) { return this.run('readwrite', s => s.delete(key)); }
  };

  function saveCustomStories() {
    try { localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories)); } catch(e){}
  }

  function storyCloudRef(story) {
    return story.isPrivate
      ? window.db.collection('users').doc(window.auth.currentUser.uid).collection('stories').doc(story.id)
      : window.db.collection('stories').doc(story.id);
  }

  async function getChapterText(story, n) {
    if (!story.chapters) return preloadStoryText(story);
    const key = `${story.id}:${n}`;
    let text = await chapterStore.get(key);
    if (text) return text;
    if (!window.db || !(window.auth != null ? window.auth.currentUser : undefined)) return '';
    try {
      const doc = await storyCloudRef(story).collection('chapters').doc(String(n)).get();
      text = doc.exists ? (doc.data().lit || '') : '';
      if (text) await chapterStore.set(key, text);
    } catch (err) {
      console.warn(`Chapter fetch difficulty, ${state.honorific}:`, err);
    }
    return text || '';
  }

  async function getFullStoryText(story) {
    if (!story.chapters) return preloadStoryText(story);
    const parts = [];
    for (let i = 0; i < story.chapters.length; i++) parts.push(await getChapterText(story, i));
    return parts.join('\n');
  }

  function chapterHeading(story) {
    const n = state.readerChapters[story.id] || 0;
    if (!story.chapters || n === 0) return story.title;
    return story.chapters[n].title || `Chapter ${n + 1}`;
  }

  function storyProgressPct(story) {
    const at = state.readerProgress[story.id] || 0;
    if (!story.chapters) {
      const text = state.storyTextCache.get(story.id) || story.rawLit || '';
      const total = text.split(/\r?\n/).filter(l => l.trim()).length;
      return total ? Math.min(100, Math.round(at / total * 100)) : 0;
    }
    const total = story.chapters.reduce((sum, c) => sum + c.lines, 0);
    const done = story.chapters.slice(0, state.readerChapters[story.id] || 0).reduce((sum, c) => sum + c.lines, 0);
    return total ? Math.min(100, Math.round((done + at) / total * 100)) : 0;
  }

  function splitIntoChapters(raw) {
    const lines = raw.replace(/\r/g, '').split('\n');
    const isHeading = l => {
      const t = l.trim();
      return t.length > 0 && t.length <= 60 && (
        /^chapter\s+([IVXLCDM]+|\d+|[A-Za-z-]+)\b/i.test(t) ||
        /^(?:BOOK|Book|PART|Part|SECTION|Section)\s+(?:[IVXLCDM]+|\d+)\b/.test(t) ||
        /^[IVXLC]+\.?$/.test(t)
      );
    };
    const heads = [];
    lines.forEach((l, i) => { if (isHeading(l)) heads.push(i); });
    let parts = [];
    if (heads.length >= 3) {
      const front = lines.slice(0, heads[0]).join('\n').trim();
      if (front.split(/\s+/).length > 200) parts.push({ title: 'Opening', text: front });
      heads.forEach((start, k) => {
        const end = k + 1 < heads.length ? heads[k + 1] : lines.length;
        parts.push({ title: lines[start].trim(), text: lines.slice(start + 1, end).join('\n').trim() });
      });
    } else {
      parts = [{ title: '', text: raw.trim() }];
    }
    const out = [];
    parts.filter(p => p.text).forEach(p => {
      const blankSeparated = /\n\s*\n/.test(p.text);
      const paras = (blankSeparated ? p.text.split(/\n\s*\n/).map(s => s.replace(/\s*\n\s*/g, ' ')) : p.text.split('\n'))
        .map(s => s.trim()).filter(Boolean);
      let buf = [];
      let count = 0;
      let piece = 0;
      const flush = () => {
        if (!buf.length) return;
        piece++;
        out.push({ title: piece === 1 ? p.title : `${p.title} (cont.)`, text: buf.join('\n') });
        buf = [];
        count = 0;
      };
      paras.forEach(s => {
        const w = s.split(/\s+/).length;
        if (count + w > 4000 && buf.length) flush();
        buf.push(s);
        count += w;
      });
      flush();
    });
    return out.length ? out : [{ title: '', text: raw.trim() }];
  }

  async function pushChapteredStoryToCloud(story, which) {
    if (!isAuthenticated || !window.db || !(window.auth != null ? window.auth.currentUser : undefined) || !story.chapters) return;
    try {
      const user = window.auth.currentUser;
      const ref = storyCloudRef(story);
      const meta = {
        title: story.title,
        author: story.author || '',
        chapters: story.chapters,
        cast: story.cast || {},
        characters: state.storyCharacters[story.id] || [],
        createdAt: story.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      if (!story.isPrivate) {
        meta.addedBy = user.uid;
        meta.addedByName = user.displayName || user.email || 'A family member';
      }
      await ref.set(meta, { merge: true });
      const indexes = which || story.chapters.map((c, i) => i);
      for (const i of indexes) {
        const lit = await chapterStore.get(`${story.id}:${i}`);
        if (lit) await ref.collection('chapters').doc(String(i)).set({ lit });
      }
      const entry = state.customStories.find(s => s.id === story.id);
      if (entry) { entry.synced = true; saveCustomStories(); }
    } catch (err) {
      console.warn(`Story sync difficulty, ${state.honorific}:`, err);
    }
  }

  async function removeStoryChapters(story) {
    if (!story.chapters) return;
    for (let i = 0; i < story.chapters.length; i++) {
      await chapterStore.remove(`${story.id}:${i}`);
      if (story.isPrivate && isAuthenticated && (window.auth != null ? window.auth.currentUser : undefined)) {
        try { await storyCloudRef(story).collection('chapters').doc(String(i)).delete(); } catch (err) {}
      }
    }
  }

  async function ensureStoryCast(story) {
    if (!story.isPrivate) return;
    const counts = new Map();
    const samples = {};
    const total = story.chapters ? story.chapters.length : 1;
    for (let n = 0; n < total; n++) {
      const text = await getChapterText(story, n);
      text.split(/\r?\n/).forEach(line => {
        const m = line.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
        if (!m) return;
        const who = m[1].trim();
        counts.set(who, (counts.get(who) || 0) + 1);
        samples[who] = samples[who] || [];
        if (samples[who].length < 3 && m[2].trim().length > 25) samples[who].push(m[2].trim().slice(0, 160));
      });
    }
    story.cast = story.cast || {};
    story.cast.Narrator = story.cast.Narrator || { pitch: 0, rate: 1.0, browserPitch: 1.0 };
    const missing = [...counts.keys()]
      .filter(who => who !== 'Narrator' && !story.cast[who])
      .sort((a, b) => counts.get(b) - counts.get(a))
      .slice(0, 14);
    if (!missing.length) return;
    const taken = Object.entries(story.cast).map(([name, p]) => `${name} (pitch ${p.pitch})`).join(', ');
    const list = missing.map(name => `- ${name} (${counts.get(name)} lines)` + (samples[name].length ? `: "${samples[name].join('" / "')}"` : '')).join('\n');
    const prompt = `You are casting voices for an audio reading of "${story.title}"${story.author ? ' by ' + story.author : ''}. One narrator voice reads every part, shifted up or down in pitch to suggest each character. Judge each character's gender, age and temperament from the sample lines and the story itself.
Rules:
- Female characters: pitch +10 to +20 semitones (older or authoritative women +10 to +14, young women +15 to +20), browserPitch 1.35 to 1.85.
- Male characters: pitch -10 to +10 semitones (older, grave or gruff men -10 to -2, young or excitable men +1 to +8), browserPitch 0.70 to 1.20.
- rate: 0.88 for slow, pompous or elderly characters up to 1.15 for quick, young or excitable ones.
- Give principal characters clearly different pitches, at least 1.5 semitones apart.
${taken ? `Already cast, so avoid these pitches: ${taken}.\n` : ''}
Characters:
${list}

Return ONLY a JSON object mapping each character name to { "pitch": number, "rate": number, "browserPitch": number }.`;
    const url = `https://generativelanguage.googleapis.com/v1beta/${getModelForConvoType('general')}:generateContent?key=${encodeURIComponent(getKeyForConvoType('general'))}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json' }
      })
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error((err != null ? (err.error != null ? err.error.message : undefined) : undefined) || `Casting error ${resp.status}`);
    }
    const data = await resp.json();
    const cast = JSON.parse(((data.candidates != null ? (data.candidates[0] != null ? (data.candidates[0].content != null ? (data.candidates[0].content.parts != null ? (data.candidates[0].content.parts[0] != null ? data.candidates[0].content.parts[0].text : undefined) : undefined) : undefined) : undefined) : undefined) || '{}').replace(/```json|```/g, '').trim());
    const num = (v, lo, hi, fallback) => (typeof v === 'number' && isFinite(v)) ? Math.max(lo, Math.min(hi, v)) : fallback;
    missing.forEach(name => {
      const p = cast[name];
      if (!p) return;
      story.cast[name] = { pitch: num(p.pitch, -20, 20, 0), rate: num(p.rate, 0.8, 1.2, 1.0), browserPitch: num(p.browserPitch, 0.6, 1.9, 1.0) };
    });
  }

  async function editChapteredStory(story) {
    const total = story.chapters.length;
    let n = Math.min(state.readerChapters[story.id] || 0, total - 1);
    if (total > 1) {
      const pick = parseInt(prompt(`Edit which chapter? (1 to ${total})`, n + 1), 10);
      if (!pick || pick < 1 || pick > total) return;
      n = pick - 1;
    }
    const text = await getChapterText(story, n);
    const label = total > 1 ? `${story.title}, ${story.chapters[n].title || 'Chapter ' + (n + 1)}` : story.title;
    openStoryReviewModal(label, text || '', async (finalLit, speakers) => {
      const entry = state.customStories.find(s => s.id === story.id);
      if (!entry) return;
      await chapterStore.set(`${entry.id}:${n}`, finalLit);
      entry.chapters[n].lines = finalLit.split(/\r?\n/).filter(l => l.trim()).length;
      state.storyCharacters[entry.id] = speakers;
      try { localStorage.setItem(LS_KEY_STORY_CHARACTERS, JSON.stringify(state.storyCharacters)); } catch(err){}
      if (JeevesReader.storyId === entry.id) JeevesReader.chapterIndex = -1;
      if (entry.isPrivate) await ensureStoryCast(entry).catch(err => console.warn('Voice casting skipped:', err));
      saveCustomStories();
      pushChapteredStoryToCloud(entry, [n]);
      renderLibrary();
    }, state.storyCharacters[story.id], story.isPrivate);
  }

  function storyAuthor(story) {
    return story.isPrivate ? (story.author || '') : 'P.G. Wodehouse';
  }

  function orderedCatalogue() {
    const full = [...state.storyCatalogue, ...state.customStories];
    const byDefault = [...full].sort((a, b) => {
      const aBuiltIn = state.storyCatalogue.some(s => s.id === a.id);
      const bBuiltIn = state.storyCatalogue.some(s => s.id === b.id);
      if (aBuiltIn !== bBuiltIn) return aBuiltIn ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    if (!state.libraryOrder.length) return byDefault;
    const known = state.libraryOrder.filter(id => byDefault.some(s => s.id === id));
    const unknown = byDefault.filter(s => !known.includes(s.id));
    return [...known.map(id => byDefault.find(s => s.id === id)), ...unknown];
  }

  let dragState = null; // { card, grid, pointerId }

  function wireDragHandle(handle, card, grid) {
    if (!handle) return;
    handle.style.touchAction = 'none';
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragState = { card, grid, pointerId: e.pointerId };
      card.classList.add('dragging');
    });
    handle.addEventListener('click', (e) => { e.stopPropagation(); });
  }

  document.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const { card, grid } = dragState;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const targetCard = under && under.closest('.story-book-card');
    if (targetCard && targetCard !== card && targetCard.parentElement === grid) {
      const rect = targetCard.getBoundingClientRect();
      const before = e.clientX < rect.left + rect.width / 2;
      grid.insertBefore(card, before ? targetCard : targetCard.nextSibling);
    }
  });

  function endDrag(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const { card, grid } = dragState;
    card.classList.remove('dragging');
    const ids = [...grid.children].map(c => c.dataset.id);
    state.libraryOrder = [...ids, ...state.libraryOrder.filter(id => !ids.includes(id))];
    try { localStorage.setItem(LS_KEY_LIBRARY_ORDER, JSON.stringify(state.libraryOrder)); } catch(err){}
    dragState = null;
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  function renderLibrary() {
    ensureArchiveTabs();
    if (!archiveContent) return;
    archiveContent.innerHTML = '';

    const toolbar = document.createElement('div');
    toolbar.className = 'archive-panel-toolbar';
    toolbar.innerHTML = `
      <input type="text" id="search-stories" placeholder="Search stories…" aria-label="Search stories">
      <button id="voice-settings-btn" class="archive-btn" type="button" title="Character Voices" style="padding:7px 12px;">🎙</button>
      <button id="add-story-btn" class="archive-btn" type="button" title="Add Story" style="padding:7px 12px;">＋</button>
    `;
    archiveContent.appendChild(toolbar);

    { const found = toolbar.querySelector('#voice-settings-btn'); if (found) found.addEventListener('click', openVoiceSettingsModal); }
    { const found = toolbar.querySelector('#add-story-btn'); if (found) found.addEventListener('click', openAddStoryModal); }

    const allStories = orderedCatalogue().map(s => ({
      ...s,
      isPrivate: !!s.isPrivate
    }));
    const jeevesStories = allStories.filter(s => !s.isPrivate);
    const personalStories = allStories.filter(s => s.isPrivate);

    const grid = document.createElement('div');
    const renderSection = (title, stories) => {
      if (stories.length === 0) return;
      const header = document.createElement('h3');
      header.textContent = title;
      archiveContent.appendChild(header);
      const sectionGrid = document.createElement('div');
      sectionGrid.className = 'story-book-grid';
      
      stories.forEach(story => {
        const card = document.createElement('div');
        card.className = `story-book-card ${story.isPrivate ? 'personal-card' : 'jeeves-card'}`;
        card.dataset.id = story.id;
        
        const progressIdx = (state.readerProgress[story.id] || 0) + (state.readerChapters[story.id] || 0);
        const pct = storyProgressPct(story);

        const bookmarkText = progressIdx > 0 ? `Bookmark: ${pct}%` : 'Bookmark: 0%';
        const isCurrent = JeevesReader.storyId === story.id && JeevesReader.isPlaying;
        const btnLabel = isCurrent ? '⏸ Pause' : (progressIdx > 0 ? '▶ Resume' : '▶ Play');
        const isCustom = state.customStories.some(s => s.id === story.id);
        const iconBtnStyle = 'flex:1; background:transparent; border:1px solid rgba(212,175,55,0.45); color:inherit; border-radius:6px; padding:4px 2px; font-size:10.5px; cursor:pointer; line-height:1.3;';

        card.innerHTML = `
          <div class="story-drag-handle" title="Drag to reorder">⠿</div>
          <div>
            <div class="story-book-title">${escapeHtml(story.title)}</div>
            <div class="story-book-author">${escapeHtml(storyAuthor(story) || 'Add author')}</div>
          </div>
          <div>
            <div class="story-book-meta">${bookmarkText}</div>
            <button class="archive-btn open-btn read-story-btn" type="button" style="width:100%; font-size:12px; padding:6px 6px;">
              ${btnLabel}
            </button>
            <div style="display:flex; gap:4px; margin-top:6px;">
              <button class="edit-story-btn" type="button" title="Edit Script" style="${iconBtnStyle}">✎ Edit</button>
              ${isCustom ? `<button class="download-story-btn" type="button" title="Download .lit" style="${iconBtnStyle}">⬇</button>` : ''}
              ${isCustom ? `<button class="delete-story-btn" type="button" title="Remove from Library" style="${iconBtnStyle}">🗑</button>` : ''}
            </div>
          </div>
        `;
        card.querySelector('.read-story-btn').onclick = async (e) => {
          e.stopPropagation();
          unlockAudio();
          if (JeevesReader.storyId === story.id && JeevesReader.isPlaying) { JeevesReader.pause(); renderLibrary(); }
          else { await startStoryFromChat(story.id); renderLibrary(); }
        };
        card.querySelector('.edit-story-btn').onclick = async (e) => {
          e.stopPropagation();
          if (story.chapters) { editChapteredStory(story); return; }
          const currentText = await preloadStoryText(story);
          openStoryReviewModal(story.title, currentText || '', (finalLit, speakers) => {
            const entry = state.customStories.find(s => s.id === story.id);
            if (entry) entry.rawLit = finalLit;
            else state.storyOverrides[story.id] = finalLit;
            state.storyCharacters[story.id] = speakers;
            state.storyTextCache.set(story.id, finalLit);
            try {
              localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories));
              localStorage.setItem(LS_KEY_STORY_OVERRIDES, JSON.stringify(state.storyOverrides));
              localStorage.setItem(LS_KEY_STORY_CHARACTERS, JSON.stringify(state.storyCharacters));
            } catch(err){}
            if (story.isPrivate) pushPrivateStoryToCloud(story, finalLit);
            else pushStoryToCloud(story.id, story.title, finalLit, false);
            renderLibrary();
          }, state.storyCharacters[story.id], story.isPrivate);
        };

        wireDragHandle(card.querySelector('.story-drag-handle'), card, sectionGrid);

        if (story.isPrivate) {
          const authorEl = card.querySelector('.story-book-author');
          authorEl.style.cursor = 'pointer';
          authorEl.title = 'Click to edit author';
          authorEl.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = prompt('Author:', story.author || '');
            if (next === null) return;
            story.author = next.trim();
            const entry = state.customStories.find(s => s.id === story.id);
            if (entry) entry.author = story.author;
            try { localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories)); } catch(err){}
            pushPrivateStoryToCloud(entry || story);
            renderLibrary();
          });
        }

        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Open ${story.title}`);
        card.addEventListener('keydown', (e) => {
          if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            card.click();
          }
        });
        card.addEventListener('click', async (e) => {
          if (e.target.closest('button') || e.target.closest('.story-drag-handle')) return;
                    showStoryLoader();
          if (!(await JeevesReader.loadStory(story))) { hideStoryLoader(); alert(`Unable to load \"${story.title}\"`); return; }
          openStoryBookModal({ ...story, title: chapterHeading(story) });
          updateReaderBar();
        });

        { const found = card.querySelector('.download-story-btn'); if (found) found.addEventListener('click', async (e) => {
          e.stopPropagation();
          downloadLitFile(story.title, await getFullStoryText(story));
        }); }

        { const found = card.querySelector('.delete-story-btn'); if (found) found.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!confirm(`Remove "${story.title}" from your library, Sir?`)) return;
          state.customStories = state.customStories.filter(s => s.id !== story.id);
          try { localStorage.setItem(LS_KEY_CUSTOM_STORIES, JSON.stringify(state.customStories)); } catch(err){}
          state.storyTextCache.delete(story.id);
          removeStoryChapters(story).then(() => { if (story.isPrivate) deletePrivateStoryFromCloud(story.id); });
          if (JeevesReader.storyId === story.id) { JeevesReader.pause(); hideReaderBar(); }
          renderLibrary();
        }); }

        sectionGrid.appendChild(card);
      });
      archiveContent.appendChild(sectionGrid);
    };

    renderSection('Jeeves Stories', jeevesStories);
    renderSection('Personal Stories', personalStories);

    grid.className = 'story-book-grid';

    const fullCatalogue = orderedCatalogue();

    archiveContent.appendChild(grid);

    { const found = toolbar.querySelector('#search-stories'); if (found) found.addEventListener('input', async (e) => {
      const term = e.target.value.toLowerCase();
      const cards = Array.from(archiveContent.querySelectorAll('.story-book-card'));
      for (const cardEl of cards) {
        const story = fullCatalogue.find(s => s.id === cardEl.dataset.id);
        const text = await preloadStoryText(story);
        const match = !term || ((story != null ? story.title : undefined) || '').toLowerCase().includes(term) || (text || '').toLowerCase().includes(term);
        cardEl.style.display = match ? 'flex' : 'none';
      }
    }); }

    archiveOverlay.classList.add('open');
  }

    async function startNewChat(){
    if (state.history.length > 0 && state.activeId !== 'default') {
      const convo = state.conversations.find(c => c.id === state.activeId);
      if (convo && convo.title === 'New Conversation') {
        convo.title = await generateTitle(state.history);
        convo.updatedAt = Date.now();
        syncConvoToCloud(convo);
      }
    }
    const id = Date.now().toString();
    state.conversations.push({ id, title: 'New Conversation', history: [], updatedAt: Date.now() });
    state.activeId = id;
    state.history = [];
    persistHistory();
    replayHistory();
    if (archiveOverlay) archiveOverlay.classList.remove('open');
  }

  function renameConversation(id, newTitle){
    const convo = state.conversations.find(c => c.id === id);
    if (convo && newTitle.trim() && newTitle.trim() !== convo.title) {
      convo.title = newTitle.trim();
      convo.updatedAt = Date.now();
      saveConvoToIDB(convo);
      syncConvoToCloud(convo);
    }
  }

  // ---------- Find within a conversation ----------
  let findHits = [];
  let findAt = 0;

  function clearFind() {
    if (chatEl) chatEl.querySelectorAll('mark.find-hit').forEach(mark => {
      const parent = mark.parentNode;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    findHits = [];
    document.getElementById('convo-find-count').textContent = '';
  }

  function runFind() {
    clearFind();
    const term = document.getElementById('convo-find-input').value.toLowerCase();
    if (!term || !chatEl) return;
    chatEl.querySelectorAll('.msg-row .bubble').forEach(bubble => {
      const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        let rest = node;
        let at = rest.nodeValue.toLowerCase().indexOf(term);
        while (at >= 0) {
          const hit = rest.splitText(at);
          rest = hit.splitText(term.length);
          const mark = document.createElement('mark');
          mark.className = 'find-hit';
          hit.parentNode.replaceChild(mark, hit);
          mark.appendChild(hit);
          findHits.push(mark);
          at = rest.nodeValue.toLowerCase().indexOf(term);
        }
      });
    });
    document.getElementById('convo-find-count').textContent = findHits.length ? '' : 'none';
  }

  function showHit(n) {
    if (!findHits.length) return;
    findAt = (n + findHits.length) % findHits.length;
    findHits.forEach((mark, i) => mark.classList.toggle('current', i === findAt));
    findHits[findAt].scrollIntoView({ block: 'center' });
    document.getElementById('convo-find-count').textContent = (findAt + 1) + ' of ' + findHits.length;
  }

  function stepFind(direction) {
    // Search again if the conversation has been redrawn since last time
    if (!findHits.length || !chatEl.contains(findHits[0])) { runFind(); showHit(direction > 0 ? 0 : -1); }
    else showHit(findAt + direction);
  }

  // Which match in the conversation looks most like the tapped snippet?
  function bestHit(snippet) {
    const plain = s => s.toLowerCase().replace(/[^a-z0-9\s]/g, '');
    const wanted = plain(snippet).split(/\s+/).filter(w => w.length > 2);
    let best = 0, bestScore = -1;
    findHits.forEach((mark, i) => {
      const bubble = mark.closest('.bubble');
      const range = document.createRange();
      range.setStart(bubble, 0);
      range.setEndBefore(mark);
      const at = range.toString().length;
      const nearby = plain(bubble.textContent.slice(Math.max(0, at - 60), at + 60));
      const score = wanted.filter(w => nearby.indexOf(w) >= 0).length;
      if (score > bestScore) { best = i; bestScore = score; }
    });
    return best;
  }

  const findInput = document.getElementById('convo-find-input');
  findInput.addEventListener('input', () => { runFind(); showHit(0); });
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); }
  });
  document.getElementById('convo-find-prev').addEventListener('click', () => stepFind(-1));
  document.getElementById('convo-find-next').addEventListener('click', () => stepFind(1));

  // Tapping a snippet in the Archives opens that conversation at that spot
  document.addEventListener('click', (e) => {
    const tile = e.target.closest('.snippet-tile');
    if (!tile) return;
    const id = tile.closest('.archive-row').dataset.id;
    const term = document.getElementById('search-archives').value;
    switchToConversation(id);
    findInput.value = term;
    setTimeout(() => { runFind(); showHit(bestHit(tile.textContent)); }, 150);
  });

  function switchToConversation(id){
    const convo = state.conversations.find(c => c.id === id);
    if (!convo) return;
    state.activeId = id;
    state.history = convo.history || [];
    persistHistory();
    replayHistory();
    archiveOverlay.classList.remove('open');
  }

  function renderArchives(){
    // If the panel is being redrawn while open, remember the search
    const oldSearch = archiveOverlay.classList.contains('open') ? document.getElementById('search-archives') : null;
    const typed = oldSearch ? oldSearch.value : '';
    const cursor = oldSearch ? oldSearch.selectionStart : 0;
    ensureArchiveTabs();
    archiveContent.innerHTML = '';

    // Dedicated toolbar for Conversations
    const toolbar = document.createElement('div');
    toolbar.className = 'archive-panel-toolbar';
    toolbar.innerHTML = `
      <input type="text" id="search-archives" placeholder="Search conversations…" aria-label="Search conversations">
      <button id="refine-titles-btn" class="archive-btn" type="button" title="Tidy up conversation titles" style="padding:7px 12px;">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="18" height="18">
          <!-- Dustpan -->
          <path d="M47,49 C47,44.6 44.4,41 41.2,41 L38.8,41 C35.6,41 33,44.6 33,49 L33,56 L25,56 C23.3,56 22,57.3 22,59 L22,76 C22,77.7 23.3,79 25,79 L53,79 C54.7,79 56,77.7 56,76 L56,59 C56,57.3 54.7,56 53,56 L47,56 Z M37,20 C37,17.8 38.3,16 40,16 C41.7,16 43,17.8 43,20 L43,41 L37,41 Z M41,25 C41,24.4 39.5,24 39,24 C38.5,24 39,24.4 39,25 L39,29 C39,29.6 39.5,30 40,30 C40.5,30 41,29.6 41,29 Z" fill="#8c642d"/>
          <path d="M25,72 L53,72 L51,62 L27,62 Z" fill="#ffffff"/>
          <!-- Broom -->
          <rect x="67" y="14" width="4" height="35" rx="2" fill="#8c642d"/>
          <path d="M69,45 C65.5,45 61,48.5 61,52 L77,52 C77,48.5 72.5,45 69,45 Z" fill="#8c642d"/>
          <path d="M60,54 L78,54 C78.5,54 79,54.5 79,55 L79,59 C79,59.5 78.5,60 78,60 L60,60 C59.5,60 59,59.5 59,59 L59,55 C59,54.5 59.5,54 60,54 Z" fill="#8c642d"/>
          <path d="M59,62 L51,79 C51,79 53,79 55,79 L60,67 L63,79 L66,67 L69,79 L72,67 L75,79 L77,79 L79,62 Z" fill="#8c642d"/>
        </svg>
      </button>
      <button id="sync-now-btn" class="archive-btn" type="button" title="Sync conversations with the cloud (push and pull)" style="padding:7px 12px;">⟳</button>
      <button id="archive-new-chat-btn" class="archive-btn" type="button" title="Start new conversation" style="padding:7px 12px;">＋</button>
    `;
    archiveContent.appendChild(toolbar);

    { const found = toolbar.querySelector('#refine-titles-btn'); if (found) found.addEventListener('click', refineAllTitles); }
    { const found = toolbar.querySelector('#archive-new-chat-btn'); if (found) found.addEventListener('click', startNewChat); }
    { const found = toolbar.querySelector('#sync-now-btn'); if (found) found.addEventListener('click', e => syncNow(e.currentTarget)); }

    const listContainer = document.createElement('div');
    listContainer.className = 'archive-list';
    listContainer.id = 'archive-convo-list';
    archiveContent.appendChild(listContainer);

    [...state.conversations].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).forEach(c => {
      const row = document.createElement('div');
      row.className = 'archive-row';
      row.dataset.id = c.id;
      const stamp = c.updatedAt ? new Date(c.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'No date recorded';
      const shortStamp = c.updatedAt ? new Date(c.updatedAt).toLocaleString('en-US', { month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }) : 'No date';
      row.innerHTML = `
        <div class="archive-title-wrap">
          <textarea class="archive-input" rows="1" aria-label="Conversation title">${escapeHtml(c.title)}</textarea>
          <div class="archive-timestamp"><span class="stamp-full">${escapeHtml(stamp)}</span><span class="stamp-short">${escapeHtml(shortStamp)}</span></div>
        </div>
        <div class="archive-row-actions">
          <button tabindex="0" class="archive-btn delete-btn" type="button" aria-label="Delete conversation" style="background:var(--claret); color:white;">✕</button>
          <button tabindex="0" class="archive-btn open-btn" type="button" aria-label="${c.id === state.activeId ? 'Current conversation' : 'Open conversation'}">${c.id === state.activeId ? 'Current' : 'Open'}</button>
        </div>
      `;

      const titleBox = row.querySelector('.archive-input');
      titleBox.addEventListener('input', () => fitTitle(titleBox));
      titleBox.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); titleBox.blur(); }
      });
      titleBox.addEventListener('blur', (e) => renameConversation(c.id, e.target.value.replace(/\s*[\r\n]+\s*/g, ' ')));
      row.querySelector('.delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm('Are you sure you wish to discard this conversation?')) {
          const targetId = c.id;
          state.conversations = state.conversations.filter(convo => convo.id !== targetId);
          chapterStore.remove('convo:' + targetId);
          if (isAuthenticated && window.db && (window.auth != null ? window.auth.currentUser : undefined)) {
            window.db.collection('users').doc(window.auth.currentUser.uid).collection('conversations').doc(targetId).delete().catch(console.error);
          }
          if (state.activeId === targetId) startNewChat();
          else persistHistory();
          renderArchives();
        }
      });
      row.querySelector('.open-btn').addEventListener('click', () => switchToConversation(c.id));
      listContainer.appendChild(row);
    });

    { const found = toolbar.querySelector('#search-archives'); if (found) found.addEventListener('input', (e) => {
      const term = e.target.value.toLowerCase();
      const rows = Array.from(listContainer.querySelectorAll('.archive-row'));
      if (!term) {
        rows.forEach(r => {
          r.style.display = 'flex';
          r.style.order = '';
          const ts = r.querySelector('.archive-timestamp');
          ts.classList.remove('has-snippets');
          if (ts.dataset.stamp) ts.innerHTML = ts.dataset.stamp;
        });
        return;
      }
      const results = rows.map(row => {
        const convo = state.conversations.find(c => c.id === row.dataset.id);
        let plainText = "";
        convo.history.forEach(turn => turn.parts.forEach(p => { 
          if(p.text && !p.text.includes('Current date and time:') && !p.text.includes('You are Reginald Jeeves')) {
            plainText += p.text.replace(/```[\s\S]*?```/g, ' ') + " "; 
          }
        }));

        const pattern = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matches = plainText.toLowerCase().match(new RegExp(pattern, 'g')) || [];
        return { row, plainText, count: matches.length, convo };
      }).filter(r => r.count > 0);

      results.sort((a, b) => b.count - a.count || b.convo.updatedAt - a.convo.updatedAt);
      
      results.forEach(({row, plainText}, i) => {
        row.style.order = i;
        row.style.display = 'flex';
        const ts = row.querySelector('.archive-timestamp');
        const words = plainText.split(/\s+/);
        const snippets = [];
        words.forEach((w, idx) => {
          if (w.toLowerCase().includes(term) && snippets.length < 3) {
            const start = Math.max(0, idx - 5);
            const end = Math.min(words.length, idx + 6);
            const splitter = new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
            const safe = words.slice(start, end).join(' ').split(splitter)
              .map((part, n) => n % 2 ? `<strong>${escapeHtml(part)}</strong>` : escapeHtml(part))
              .join('');
            snippets.push('<button type="button" class="snippet-tile">...' + safe + '...</button>');          }
        });
        if (!ts.dataset.stamp) ts.dataset.stamp = ts.innerHTML;
        ts.classList.add('has-snippets');
        ts.innerHTML = snippets.join('');
      });
      rows.filter(r => !results.find(res => res.row === r)).forEach(r => r.style.display = 'none');
    }); }

    archiveOverlay.classList.add('open');
    fitAllTitles();
    { const found = toolbar.querySelector('#search-archives'); if (found) found.focus(); }
    if (typed) {
      const box = document.getElementById('search-archives');
      box.value = typed;
      box.dispatchEvent(new Event('input'));
      box.setSelectionRange(cursor, cursor);
    }
  }

  function fitTitle(box){
    if (!box.offsetParent) return; // hidden, nothing to measure
    box.style.height = 'auto';
    box.style.height = box.scrollHeight + 'px';
  }
  function fitAllTitles(){
    archiveContent.querySelectorAll('.archive-input').forEach(fitTitle);
  }
  window.addEventListener('resize', fitAllTitles);

  { const found = document.getElementById('new-chat-btn'); if (found) found.addEventListener('click', startNewChat); }
  { const found = document.getElementById('archive-btn'); if (found) found.addEventListener('click', () => {
    const btn = document.getElementById('archive-btn');
    if (btn) btn.classList.add('active');
    if (archiveOverlay) archiveOverlay.classList.add('open');

    const renderCurrent = () => {
      if (state.activeArchiveTab === 'library') {
        renderLibrary();
      } else if (state.activeArchiveTab === 'book') {
        renderBookOfJeeves();
      } else if (state.activeArchiveTab === 'recipes') {
        renderRecipeBox();
      } else {
        renderArchives();
      }
    };

    renderCurrent();

    if (isAuthenticated && window.db && (window.auth != null ? window.auth.currentUser : undefined)) {
      Promise.all([pullCloudArchives(), pullCloudStories()])
        .then(() => {
          if ((archiveOverlay != null ? archiveOverlay.classList.contains('open') : undefined)) {
            renderCurrent();
          }
        })
        .catch(console.error)
        .finally(() => {
          if (btn) btn.classList.remove('active');
        });
    } else {
      if (btn) btn.classList.remove('active');
    }
  }); }

  function closeArchives(){
    if (archiveOverlay) archiveOverlay.classList.remove('open');
    { const found = document.getElementById('archive-btn'); if (found) found.focus(); }
  }

  if (closeArchivesBtn) closeArchivesBtn.addEventListener('click', closeArchives);
  if (archiveOverlay) archiveOverlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeArchives();
    }
  });
  // ------------ Offline Reader ----------
  let currentBook = null;
let ttsUtterance = null;

async function loadLocalBook(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    const text = e.target.result;
    const pages = text.match(/.{1,1500}/g) || [text]; // Chunking for pages
    const container = document.getElementById('book-container');
    container.innerHTML = pages.map(p => `<div class="page"><div class="page-content">${p}</div></div>`).join('');
    
    currentBook = new St.PageFlip(container, { width: 400, height: 600, size: "fixed" });
    currentBook.loadFromHTML(document.querySelectorAll('.page'));
    document.getElementById('offline-reader-view').style.display = 'block';
  };
  reader.readAsText(file);
}

function toggleTTS(text) {
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  } else {
    ttsUtterance = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(ttsUtterance);
  }
}

  { const found = document.getElementById('refine-titles-btn'); if (found) found.addEventListener('click', refineAllTitles); }
  { const found = document.getElementById('archive-new-chat-btn'); if (found) found.addEventListener('click', startNewChat); }
  
  // ---------- Event wiring ----------

  { const found = document.getElementById('auth-btn'); if (found) found.addEventListener('click', () => {
    if (isAuthenticated) {
      signOutUser();
    } else {
      signInWithGoogle();
    }
  }); }
  if (settingsBtn) settingsBtn.addEventListener('click', openModal);
  if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
  if (modalOverlay) modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
  if (saveSettingsBtn) saveSettingsBtn.addEventListener('click', saveSettings);
  if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', clearConversation);
  if (refreshAppBtn) refreshAppBtn.addEventListener('click', refreshAppCache);

  if (verifyModelBtn) verifyModelBtn.addEventListener('click', verifySelectedModel);

  document.querySelectorAll('input[name="theme"]').forEach(radio => {
    radio.addEventListener('change', (e) => applyTheme(e.target.value));
  });

  const testVoiceBtn = document.getElementById('test-voice-btn');
  if (testVoiceBtn) testVoiceBtn.addEventListener('click', async () => {
    unlockAudio();
    const currentRate = parseFloat(((found) => found != null ? found.value : undefined)(document.getElementById('tts-rate-input'))) || state.ttsRate || 1.0;
    state.ttsRate = currentRate;
    stopSpeech();
    
    // We temporarily bypass the cloud if forceLocalTTS is active
    const originalQuota = getTtsQuota();
    if (forceLocalTTS) {
      // Temporarily set quota to max to force local fallback in speak()
      localStorage.setItem(LS_KEY_TTS_QUOTA, JSON.stringify({ count: 999999, month: 'test' }));
    }
    
    // speak(`At your service, ${state.honorific}. The vocal faculties appear in ${forceLocalTTS ? 'local' : 'streaming'} working order.`);
    speak(`How do you do, ${state.honorific}? I shall endeavor to give satisfaction.`);
    
    // Restore quota
    if (forceLocalTTS) {
      localStorage.setItem(LS_KEY_TTS_QUOTA, JSON.stringify({ count: originalQuota, month: 'test' }));
    }
  });


  const rateSlider = document.getElementById('tts-rate-slider');
  const rateInput = document.getElementById('tts-rate-input');
  const rateVal = document.getElementById('tts-rate-val');
  if (rateSlider && rateInput && rateVal) {
    rateSlider.addEventListener('input', (e) => {
      rateInput.value = e.target.value;
      rateVal.textContent = Number(e.target.value).toFixed(2);
    });
    rateInput.addEventListener('input', (e) => {
      rateSlider.value = e.target.value;
      rateVal.textContent = Number(e.target.value || 1.0).toFixed(2);
    });
  }

  if (modelSelect) modelSelect.addEventListener('change', () => {
    loadPricingFieldsForModel(modelSelect.value);
  });

  if (freeTierCheck) freeTierCheck.addEventListener('change', () => {
    if (pricingInputsWrap) pricingInputsWrap.style.display = freeTierCheck.checked ? 'none' : 'flex';
    updateSessionTotalNote();
  });
  if (priceInputEl) priceInputEl.addEventListener('input', () => {
    if ((modelSelect != null ? modelSelect.value : undefined)) {
      state.pricing[modelSelect.value] = state.pricing[modelSelect.value] || {};
      state.pricing[modelSelect.value].inputPerM = priceInputEl.value;
      state.pricing[modelSelect.value].free = false;
    }
    updateSessionTotalNote();
  });
  if (priceOutputEl) priceOutputEl.addEventListener('input', () => {
    if ((modelSelect != null ? modelSelect.value : undefined)) {
      state.pricing[modelSelect.value] = state.pricing[modelSelect.value] || {};
      state.pricing[modelSelect.value].outputPerM = priceOutputEl.value;
      state.pricing[modelSelect.value].free = false;
    }
    updateSessionTotalNote();
  });

  { const found = document.getElementById('convo-type'); if (found) found.addEventListener('change', (e) => {
    state.convoType = e.target.value;
    try { localStorage.setItem('jeeves_convo_type', state.convoType); } catch(err){}
  }); }

  // Listen for changes within the dynamic API key list
  { const found = document.getElementById('api-keys-list'); if (found) found.addEventListener('input', (e) => {
    // Only react to the active key's field, and only once it looks like a real key
    if (e.target.tagName === 'INPUT' && e.target.id === `key-input-${state.activeKeyIndex}`) {
      clearTimeout(fetchDebounce);
      const val = e.target.value.trim();
      if (val.length < 20) return;
      // Fetch using the current key being edited
      fetchDebounce = setTimeout(() => fetchModels(val, state.model), 600);
    }
  }); }

  if (sendBtn) sendBtn.addEventListener('click', sendMessage);
  if (inputEl) inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  if (inputEl) inputEl.addEventListener('input', autoResizeInput);
  autoResizeInput();

  // ---------- Screen-Blanking Battery Saver Mode ----------
  let screenWakeLock = null;

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        screenWakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (e) {
      console.warn('Wake lock could not be acquired:', e);
    }
  }

  function releaseWakeLock() {
    if (screenWakeLock) {
      screenWakeLock.release().catch(() => {});
      screenWakeLock = null;
    }
  }

  function initBlankScreenMode() {
    const startToken = document.getElementById('blank-screen-token');
    const overlay = document.getElementById('blank-screen-overlay');
    const activeToken = document.getElementById('blank-screen-drag-token');
    const homeTarget = document.getElementById('blank-screen-home-target');
    const targetBar = document.querySelector('.composer-label-row');
    if (!startToken || !overlay || !activeToken || !homeTarget || !targetBar) return;

    let isDraggingStart = false;
    let isDraggingActive = false;

    // 1. Drag crescent moon upward into instructions bar
    startToken.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDraggingStart = true;
      startToken.setPointerCapture(e.pointerId);
      targetBar.classList.add('drop-target-active');
    });

    startToken.addEventListener('pointermove', (e) => {
      if (!isDraggingStart) return;
      const targetRect = targetBar.getBoundingClientRect();
      const inTarget = e.clientY >= targetRect.top && e.clientY <= targetRect.bottom + 20;
      targetBar.style.background = inTarget ? 'rgba(184, 146, 90, 0.25)' : '';
    });

    const endStartDrag = (e) => {
      if (!isDraggingStart) return;
      isDraggingStart = false;
      targetBar.classList.remove('drop-target-active');
      targetBar.style.background = '';
      try { startToken.releasePointerCapture(e.pointerId); } catch(err) {}

      const targetRect = targetBar.getBoundingClientRect();
      if (e.clientY <= targetRect.bottom + 25) {
        overlay.classList.add('active');
        requestWakeLock();

        // Align dim blue home beacon directly over the initial button coordinates
        const sRect = startToken.getBoundingClientRect();
        homeTarget.style.left = `${sRect.left + sRect.width / 2}px`;
        homeTarget.style.top = `${sRect.top + sRect.height / 2}px`;
        homeTarget.classList.remove('lit', 'hover');

        // Position active crescent moon at the release point
        const x = Math.max(30, Math.min(window.innerWidth - 30, e.clientX));
        const y = Math.max(30, Math.min(window.innerHeight - 30, e.clientY));
        activeToken.style.left = `${x}px`;
        activeToken.style.top = `${y}px`;
      }
    };
    startToken.addEventListener('pointerup', endStartDrag);
    startToken.addEventListener('pointercancel', endStartDrag);

    // 2. Drag moon back down to the home target to awaken
    activeToken.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDraggingActive = true;
      activeToken.setPointerCapture(e.pointerId);
      homeTarget.classList.add('lit');
    });

    activeToken.addEventListener('pointermove', (e) => {
      if (!isDraggingActive) return;
      activeToken.style.left = `${e.clientX}px`;
      activeToken.style.top = `${e.clientY}px`;

      const tRect = homeTarget.getBoundingClientRect();
      const dist = Math.hypot(e.clientX - (tRect.left + tRect.width / 2), e.clientY - (tRect.top + tRect.height / 2));
      homeTarget.classList.toggle('hover', dist < 55);
    });

    const endActiveDrag = (e) => {
      if (!isDraggingActive) return;
      isDraggingActive = false;
      try { activeToken.releasePointerCapture(e.pointerId); } catch(err) {}

      const tRect = homeTarget.getBoundingClientRect();
      const dist = Math.hypot(e.clientX - (tRect.left + tRect.width / 2), e.clientY - (tRect.top + tRect.height / 2));

      homeTarget.classList.remove('lit', 'hover');

      if (dist < 65) {
        overlay.classList.remove('active');
        releaseWakeLock();
      } else {
        // Return token to the center area if dropped in mid-screen
        const targetRect = targetBar.getBoundingClientRect();
        activeToken.style.left = `${window.innerWidth / 2}px`;
        activeToken.style.top = `${targetRect.top || (window.innerHeight - 90)}px`;
      }
    };
    activeToken.addEventListener('pointerup', endActiveDrag);
    activeToken.addEventListener('pointercancel', endActiveDrag);
  }

  if (/[?&]debug\b/.test(location.search)) {
    window.jeevesSyncNow = async function() {
      if (!(window.auth != null ? window.auth.currentUser : undefined)) { console.warn('Jeeves: not signed in'); return; }
      for (const s of state.customStories.filter(s => s.isPrivate)) {
        if (s.chapters) await pushChapteredStoryToCloud(s);
        else await pushPrivateStoryToCloud(s);
      }
      await pullCloudStories();
      if (archiveOverlay.classList.contains('open') && state.activeArchiveTab === 'library') renderLibrary();
      console.log('Jeeves: sync complete');
    };
  }

  // ---------- Init ----------
  window.addEventListener('scroll', () => {
    if (window.scrollX !== 0) window.scrollTo(0, window.scrollY);
  }, { passive: true });
  const savedConvoType = localStorage.getItem('jeeves_convo_type');
  const convoTypeEl = document.getElementById('convo-type');
  if (savedConvoType && convoTypeEl && [...convoTypeEl.options].some(o => o.value === savedConvoType)) {
    state.convoType = savedConvoType;
    convoTypeEl.value = savedConvoType;
  }
  initBlankScreenMode();
  harvestNotesAndRecipes();
  replayHistory();
  hydrateConversationsFromIDB().then(harvestNotesAndRecipes);
  updateComposerHint();
  if (sessionStorage.getItem('jeeves_just_updated')) {
    sessionStorage.removeItem('jeeves_just_updated');
    addSystemNote('Application cache successfully purged and latest files loaded.');
  }
  if (!state.apiKey) {
    setTimeout(() => { if (!state.apiKey) openModal(); }, 2500);
  }
  async function hydrateConversationsFromIDB() {
    const stored = (await chapterStore.getAll()).filter(v => v && typeof v === 'object' && v.id && Array.isArray(v.history));
    const byId = new Map(state.conversations.map(c => [c.id, c]));
    stored.forEach(c => {
      const local = byId.get(c.id);
      if (!local || ((c.updatedAt || 0) >= (local.updatedAt || 0) && (c.history || []).length >= (local.history || []).length)) byId.set(c.id, c);
    });
    state.conversations = Array.from(byId.values());
    state.conversations.forEach(c => {
      if (stored.find(s => s.id === c.id) !== c) saveConvoToIDB(c);
    });
    const active = state.conversations.find(c => c.id === state.activeId);
    if (active) {
      state.history = active.history || [];
    } else if (state.conversations.length) {
      // It really is gone, so open the most recently updated one
      const newest = state.conversations.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      state.activeId = newest.id;
      state.history = newest.history || [];
    }
    replayHistory();
  }

  function detectRecipeInPrompt(text) {
    const recipes = JSON.parse(localStorage.getItem('jeeves_recipes') || '[]');
    const found = recipes.find(r => r.title && text.toLowerCase().includes(r.title.toLowerCase()));
    return found ? found.title : '';
  }
})();