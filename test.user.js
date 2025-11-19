// ==UserScript==
// @name         AI Helper
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Select text and click the 'Ask AI' button to get an answer in a modal.
// @author       You
// @match        *://*/*
// @grant        GM_xmlhttpRequest
// @connect      api.openrouter.ai
// @connect      api.openai.com
// @connect      api.anthropic.com
// @updateURL    https://github.com/YOUR_USERNAME/YOUR_REPO/raw/main/ai-helper.user.js
// @downloadURL  https://github.com/YOUR_USERNAME/YOUR_REPO/raw/main/ai-helper.user.js
// ==/UserScript==

(function() {
    'use strict';

    /* --- Data for AI Providers --- */
    const providerData = {
        openrouter: {
            url: 'https://openrouter.ai/api/v1/chat/completions',
            keyName: 'openRouterApiKey',
            models: ['mistralai/mistral-7b-instruct:free', 'google/gemini-flash-1.5', 'openai/gpt-4o-mini', 'meta-llama/llama-3-8b-instruct:free', 'anthropic/claude-3-haiku']
        },
        openai: {
            url: 'https://api.openai.com/v1/chat/completions',
            keyName: 'openAIApiKey',
            models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo', 'gpt-3.5-turbo']
        },
        anthropic: {
            url: 'https://api.anthropic.com/v1/messages',
            keyName: 'anthropicApiKey',
            models: ['claude-3-haiku-20240307', 'claude-3-sonnet-20240229', 'claude-3-opus-20240229']
        }
    };

    /* --- 1. CREATE NEW MINIMALIST AI BAR --- */
    const g = document.createElement('div');
    g.id = 'aiToolbox';
    g.style = `
        position: fixed; top: 20px; right: 20px;
        z-index: 999999; padding: 6px 8px; background: rgba(10,10,10,0.95);
        backdrop-filter: blur(8px); color: #eee; font-family: Arial, sans-serif;
        border-radius: 10px; border: 1px solid #555;
        width: auto; /* Auto width to fit content */
        display: flex; align-items: center; gap: 5px;
        cursor: move; box-shadow: 0 4px 15px rgba(0,0,0,0.3);
    `;

    /* --- Minimal styles for buttons --- */
    g.innerHTML = `
        <style>
            #aiToolbox .vt-btn {
                background: #333; border: 1px solid #555;
                color: #ddd; cursor: pointer;
                padding: 5px 8px; font-size: 12px; font-weight: bold; line-height: 1;
                border-radius: 6px;
                transition: all 0.2s ease;
            }
            #aiToolbox .vt-btn:hover { color: #fff; background: #4a4a4a; border-color: #777; }
        </style>
        
        <button id="vtAskAI" class="vt-btn" title="Ask AI (select text first)">Ask AI</button>
        <button id="vtSettings" class="vt-btn" title="AI Settings">Settings</button>
        <button id="vtClose" class="vt-btn" title="Close" style="padding: 5px 7px;">X</button>
    `;
    document.body.appendChild(g);

    /* --- 2. EVENT LISTENERS --- */
    document.getElementById('vtClose').onclick = () => g.remove();
    document.getElementById('vtSettings').onclick = createSettingsModal;
    document.getElementById('vtAskAI').onclick = handleAIQuery;

    makeDraggable(g);
    
    /* --- 3. AI & SETTINGS MODAL Functions --- */

    /* --- Creates the Settings Popup (Modal) --- */
    function createSettingsModal() {
        if (document.getElementById('aiSettingsModal')) return;
        
        const modalBackdrop = document.createElement('div');
        modalBackdrop.id = 'aiSettingsModal';
        modalBackdrop.innerHTML = `
            <style>
                .vt-modal-backdrop {
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    background: rgba(0,0,0,0.5); z-index: 1000000;
                }
                .vt-modal-content {
                    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
                    background: #181818; border-radius: 10px; border: 1px solid #555;
                    padding: 16px; width: 300px; box-shadow: 0 5px 20px rgba(0,0,0,0.4);
                    color: #eee; font-family: Arial, sans-serif; font-size: 14px;
                }
                .vt-modal-content h3 { margin: 0 0 15px 0; text-align: center; font-size: 16px; }
                .vt-modal-content label { display: block; font-size: 12px; color: #aaa; margin-bottom: 3px; }
                .vt-modal-content select, .vt-modal-content input, .vt-modal-content textarea {
                    width: 100%; border-radius: 6px; box-sizing: border-box;
                    font-family: Arial, sans-serif; font-size: 13px;
                    background: #2b2b2b; color: #fff; border: 1px solid #555;
                    padding: 8px; margin-bottom: 10px;
                }
                .vt-modal-content textarea { height: 200px; white-space: pre-wrap; word-wrap: break-word; font-size: 12px; line-height: 1.5; resize: none; }
                .vt-modal-btn { 
                    width: 100%; border-radius: 6px; padding: 8px; 
                    background: #333; border: 1px solid #555;
                    color: #ddd; cursor: pointer; font-size: 13px;
                    transition: all 0.2s ease;
                }
                .vt-modal-btn:hover { color: #fff; background: #4a4a4a; border-color: #777; }
            </style>
            <div class="vt-modal-backdrop">
                <div class="vt-modal-content">
                    <h3>AI Settings</h3>
                    <label for="aiProvider">AI Provider</label>
                    <select id="aiProvider">
                        <option value="openrouter">OpenRouter</option>
                        <option value="openai">OpenAI</option>
                        <option value="anthropic">Anthropic</option>
                    </select>
                    <label for="aiModel">Model</label>
                    <select id="aiModel"></select>
                    <label for="aiApiKey">API Key</label>
                    <input id="aiApiKey" type="password" placeholder="Your API Key">
                    <button id="aiSaveSettings" class="vt-modal-btn">Save & Close</button>
                </div>
            </div>
        `;
        document.body.appendChild(modalBackdrop);

        document.getElementById('aiProvider').onchange = updateModelDropdown;
        document.getElementById('aiSaveSettings').onclick = saveSettings;
        
        const backdrop = modalBackdrop.querySelector('.vt-modal-backdrop');
        if (backdrop) {
            backdrop.onclick = (e) => {
                if (e.target === backdrop) modalBackdrop.remove();
            };
        }

        loadSettings();
        updateModelDropdown();
    }

    /* --- Updates the models dropdown based on provider --- */
    function updateModelDropdown() {
        const provider = document.getElementById('aiProvider').value;
        const modelSelect = document.getElementById('aiModel');
        const models = providerData[provider].models;
        const savedModel = localStorage.getItem('aiModel');
        modelSelect.innerHTML = '';
        for (const model of models) {
            const selected = (model === savedModel) ? 'selected' : '';
            modelSelect.innerHTML += `<option value="${model}" ${selected}>${model}</option>`;
        }
    }

    /* --- Loads saved settings into the modal --- */
    function loadSettings() {
        const savedProvider = localStorage.getItem('aiProvider');
        if (savedProvider) {
            document.getElementById('aiProvider').value = savedProvider;
        }
        const keyName = providerData[savedProvider || 'openrouter'].keyName;
        const savedKey = localStorage.getItem(keyName);
        if (savedKey) {
            document.getElementById('aiApiKey').value = savedKey;
        }
    }

    /* --- Saves settings from modal to localStorage --- */
    function saveSettings() {
        const provider = document.getElementById('aiProvider').value;
        const model = document.getElementById('aiModel').value;
        const apiKey = document.getElementById('aiApiKey').value;
        const keyName = providerData[provider].keyName;

        localStorage.setItem('aiProvider', provider);
        localStorage.setItem('aiModel', model);
        if (apiKey) {
            localStorage.setItem(keyName, apiKey);
        }

        const modal = document.getElementById('aiSettingsModal');
        if (modal) modal.remove();
    }

    /* --- THIS IS THE NEW FUNCTION that shows the answer in a modal --- */
    function showAIAnswer(text, showCloseButton) {
        let modalBackdrop = document.getElementById('aiAnswerModal');
        
        if (!modalBackdrop) {
            modalBackdrop = document.createElement('div');
            modalBackdrop.id = 'aiAnswerModal';
            modalBackdrop.innerHTML = `
                <div class="vt-modal-backdrop">
                    <div class="vt-modal-content">
                        <h3>AI Response</h3>
                        <textarea id="aiAnswerText" readonly></textarea>
                        <button id="aiAnswerClose" class="vt-modal-btn" style="display: none;">Close</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modalBackdrop);
            
            const closeBtn = document.getElementById('aiAnswerClose');
            closeBtn.onclick = () => modalBackdrop.remove();
            
            const backdrop = modalBackdrop.querySelector('.vt-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = (e) => {
                    if (e.target === backdrop && showCloseButton) modalBackdrop.remove();
                };
            }
        }
        
        document.getElementById('aiAnswerText').value = text;
        document.getElementById('aiAnswerClose').style.display = showCloseButton ? 'block' : 'none';
    }


    /* --- Handles the "Ask AI" button click --- */
    function handleAIQuery() {
        const prompt = window.getSelection().toString().trim();
        if (!prompt) {
            alert("Please select (highlight) some text on the page to use as a prompt.");
            return;
        }

        const provider = localStorage.getItem('aiProvider') || 'openrouter';
        const model = localStorage.getItem('aiModel');
        const keyName = providerData[provider].keyName;
        const apiKey = localStorage.getItem(keyName);

        if (!apiKey || !model) {
            alert("AI not configured. Please set your API Key and Model in the Settings menu.");
            return;
        }

        /* --- Show the "Thinking..." modal --- */
        showAIAnswer("Thinking...", false);

        let url = providerData[provider].url;
        let headers = { 'Content-Type': 'application/json' };
        let body = {};
        let apiMessages = [{ role: 'user', content: prompt }];

        switch (provider) {
            case 'openrouter':
            case 'openai':
                headers['Authorization'] = `Bearer ${apiKey}`;
                body = { model: model, messages: apiMessages };
                break;
            case 'anthropic':
                headers['x-api-key'] = apiKey;
                headers['anthropic-version'] = '2023-06-01';
                body = { model: model, messages: apiMessages, max_tokens: 2048 };
                break;
        }

        /* --- THIS IS THE NEW FETCH LOGIC --- */
        /* --- It uses GM_xmlhttpRequest to bypass CSP --- */
        GM_xmlhttpRequest({
            method: "POST",
            url: url,
            headers: headers,
            data: JSON.stringify(body),
            onload: function(response) {
                try {
                    const data = JSON.parse(response.responseText);
                    let aiResponse = '';

                    if (provider === 'anthropic') {
                        aiResponse = data.content?.[0]?.text;
                    } else {
                        aiResponse = data.choices?.[0]?.message?.content;
                    }

                    if (!aiResponse) throw new Error('Empty response from AI.');
                    showAIAnswer(aiResponse, true); // Show final answer
                } catch (error) {
                    console.error('AI Error:', error);
                    showAIAnswer(`Error parsing response: ${error.message}`, true);
                }
            },
            onerror: function(error) {
                console.error('GM_xmlhttpRequest Error:', error);
                showAIAnswer(`Error: Request Failed. Check console for details.`, true);
            }
        });
    }

    /* --- Generic Draggable Function --- */
    function makeDraggable(element) {
        let ox = 0, oy = 0, drag = false;
        element.onmousedown = (e) => {
            if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') {
                drag = true;
                ox = e.clientX - element.offsetLeft;
                oy = e.clientY - element.offsetTop;
                e.preventDefault();
            }
        };
        document.onmouseup = () => drag = false;
        document.onmousemove = (e) => {
            if (drag) {
                element.style.left = (e.clientX - ox) + 'px';
                element.style.top = (e.clientY - oy) + 'px';
                element.style.transform = 'none';
            }
        };
    }

})();
