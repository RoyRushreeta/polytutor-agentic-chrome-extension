// API Configuration - Loaded securely from config file
let GEMINI_API_KEY = '';
let NEWSDATA_API_KEY = '';

// Load API keys securely from config file
async function loadApiKeys() {
    try {
        // Import the config module
        const configModule = await import(chrome.runtime.getURL('config.env.js'));
        const config = configModule.default || window.API_CONFIG;
        
        if (config) {
            GEMINI_API_KEY = config.GEMINI_API_KEY;
            NEWSDATA_API_KEY = config.NEWSDATA_API_KEY;
            console.log('🔐 [SECURITY] API keys loaded securely from config file');
            
            // Validate API keys
            if (!GEMINI_API_KEY || GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY_HERE') {
                console.error('❌ [SECURITY] Gemini API key not configured in config.env.js');
            }
            if (!NEWSDATA_API_KEY || NEWSDATA_API_KEY === 'YOUR_NEWSDATA_API_KEY_HERE') {
                console.error('❌ [SECURITY] NewsData API key not configured in config.env.js');
            }
        } else {
            throw new Error('Config object not found');
        }
    } catch (error) {
        console.error('❌ [SECURITY] Failed to load API keys from config.env.js:', error);
        console.error('📋 [SECURITY] Please ensure config.env.js exists with your API keys');
        
        // Fallback to environment variables if available (for development)
        GEMINI_API_KEY = process?.env?.GEMINI_API_KEY || 'YOUR_GEMINI_API_KEY_HERE';
        NEWSDATA_API_KEY = process?.env?.NEWSDATA_API_KEY || 'YOUR_NEWSDATA_API_KEY_HERE';
    }
}

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const WIKIPEDIA_API_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const WIKIPEDIA_SEARCH_API_URL = 'https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*';
const NEWSDATA_API_URL = 'https://newsdata.io/api/1/news';
const OPENMETEO_API_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_API_URL = 'https://nominatim.openstreetmap.org/search';

// Agent Logs
let agentLogs = [];

// Initialize API keys when extension starts
chrome.runtime.onStartup.addListener(loadApiKeys);
chrome.runtime.onInstalled.addListener(loadApiKeys);

// Load API keys immediately
loadApiKeys();

// Service Worker Event Listeners
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'runAgent') {
        // Ensure API keys are loaded before processing
        if (!GEMINI_API_KEY || GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY_HERE') {
            loadApiKeys().then(() => {
                runMultiSourceAgenticFlow(request.query)
                    .then(result => sendResponse({ success: true, result }))
                    .catch(error => sendResponse({ success: false, error: error.message }));
            });
        } else {
            runMultiSourceAgenticFlow(request.query)
                .then(result => sendResponse({ success: true, result }))
                .catch(error => sendResponse({ success: false, error: error.message }));
        }
        return true; // Keep the message channel open for async response
    }
});

// Initialize agent logs on startup
chrome.runtime.onStartup.addListener(initializeLogs);
chrome.runtime.onInstalled.addListener(initializeLogs);

async function initializeLogs() {
    try {
        const result = await chrome.storage.local.get(['agentLogs']);
        agentLogs = result.agentLogs || [];
    } catch (error) {
        console.error('Error initializing logs:', error);
        agentLogs = [];
    }
}

async function runMultiSourceAgenticFlow(query) {
    // Clear previous logs for new run
    agentLogs = [];
    
    // Validate query input
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
        const errorMsg = `Invalid query received: ${JSON.stringify(query)}`;
        await logMessage('ERROR', errorMsg);
        throw new Error('Please provide a valid query');
    }
    
    query = query.trim();
    await logMessage('INIT', `Starting multi-source agentic flow for query: ${query}`);
    
    try {
        // Step 1: LLM Planning - Decide which data source to use
        await logMessage('PLAN', 'Asking Gemini Flash 2.0 to choose data source...');
        console.log('🤖 [LLM DECISION] Step 1: Tool Selection');
        console.log('📝 Query to analyze:', query);
        console.log('🔍 Available tools: WIKIPEDIA, NEWSDATA, OPENMETEO');
        
        const planPrompt = `You are an intelligent learning agent. Analyze this query: "${query}"

Select the BEST data source based on the query content:

**WIKIPEDIA** - Choose for:
- Educational explanations and concepts  
- Historical information and facts
- Scientific processes and definitions
- General knowledge topics
- Examples: "How does photosynthesis work?", "History of Rome", "What is machine learning?"

**NEWSDATA** - Choose for:
- Recent news and current events
- Trending topics and latest developments  
- Anything happening "today", "recently", "this week"
- Examples: "Latest AI developments", "Current political events", "Recent discoveries"

**OPENMETEO** - Choose for:
- Weather conditions and forecasts
- Temperature queries
- Climate-related questions
- Examples: "Weather in London", "Temperature in Tokyo", "Is it raining?"

**SELECTION RULE**: Choose the tool that matches the query type most directly. If the query asks about temperature/weather, choose OPENMETEO. If it asks about recent news/events, choose NEWSDATA. For explanations/education/history, choose WIKIPEDIA.

Respond with EXACTLY this JSON format:
{
  "tool": "OPENMETEO",
  "reasoning": "This query asks about temperature, which is a weather-related question that OPENMETEO handles perfectly."
}

Tool must be exactly one of: WIKIPEDIA, NEWSDATA, or OPENMETEO`;

        console.log('📤 [LLM PROMPT] Sending tool selection prompt to Gemini Flash 2.0...');
        
        const planResponse = await callGeminiAPI(planPrompt);
        console.log('📨 [LLM RESPONSE] Raw response received:', planResponse);
        
        const planData = parseToolPlan(planResponse);
        console.log('🧠 [LLM DECISION] Tool Selection Result:');
        console.log('  ✅ Selected Tool:', planData.tool);
        console.log('  💭 LLM Reasoning:', planData.reasoning);
        
        await logMessage('PLAN_RESULT', `Raw LLM response: ${planResponse}`);
        await logMessage('PLAN_PARSED', `Tool: ${planData.tool}, Reasoning: ${planData.reasoning}`);
        
        const selectedTool = planData.tool;
        
        // Debug log
        console.log('Query:', query);
        console.log('Selected tool:', selectedTool);
        console.log('Plan response:', planResponse);
        
        // Step 2: Tool Call - Execute the chosen tool
        let toolResult = '';
        let toolData = {};
        
        switch (selectedTool) {
            case 'WIKIPEDIA':
                await logMessage('TOOL_CALL', `Fetching Wikipedia data for: ${query}`);
                try {
                    toolResult = await fetchWikipediaData(query);
                    toolData = { source: 'Wikipedia', query: query };
                    await logMessage('TOOL_RESULT', `Wikipedia: Retrieved ${toolResult.length} characters`);
                } catch (error) {
                    await logMessage('TOOL_ERROR', `Wikipedia failed: ${error.message}. Asking LLM to decide next step.`);
                    // Let LLM decide what to do when Wikipedia fails
                    const fallbackDecisionPrompt = `The Wikipedia tool failed with error: "${error.message}" for the query "${query}".

As an intelligent agent, what should you do next?

Options:
1. NEWSDATA - Try to find current information about this topic in news sources
2. DIRECT_ANSWER - Use your existing knowledge to answer the query
3. INFORM_USER - Inform the user that information is not available

Consider the original query and error, then respond with ONLY the chosen option (NEWSDATA, DIRECT_ANSWER, or INFORM_USER) and briefly explain your reasoning.`;

                    console.log('🤖 [LLM DECISION] Wikipedia Failed - Asking LLM for Fallback Strategy');
                    console.log('📤 [LLM PROMPT] Fallback decision prompt sent');
                    
                    const fallbackDecision = await callGeminiAPI(fallbackDecisionPrompt);
                    console.log('📨 [LLM RESPONSE] Fallback decision:', fallbackDecision);
                    
                    const fallbackTool = extractWikipediaFallbackChoice(fallbackDecision);
                    console.log('🧠 [LLM DECISION] Fallback Strategy:');
                    console.log('  🔄 Chosen fallback:', fallbackTool);
                    console.log('  💭 LLM reasoning:', fallbackDecision);
                    
                    await logMessage('FALLBACK_DECISION', `LLM chose: ${fallbackTool}. Reasoning: ${fallbackDecision}`);
                    
                    if (fallbackTool === 'NEWSDATA') {
                        try {
                            toolResult = await fetchNewsData(query);
                            toolData = { source: 'NewsData.io (LLM Fallback)', query: query };
                            await logMessage('TOOL_RESULT', `LLM-directed NewsData: Retrieved news articles`);
                        } catch (newsError) {
                            toolResult = `Both Wikipedia and NewsData failed. Wikipedia error: ${error.message}. NewsData error: ${newsError.message}`;
                            toolData = { source: 'Error Report', query: query };
                        }
                    } else if (fallbackTool === 'DIRECT_ANSWER') {
                        toolResult = `Wikipedia is currently unavailable (${error.message}). I'll use my existing knowledge to help with "${query}".`;
                        toolData = { source: 'LLM Direct Knowledge', query: query };
                    } else {
                        toolResult = `Information is not available for "${query}" due to: ${error.message}. Please try again later or rephrase your query.`;
                        toolData = { source: 'User Information', query: query };
                    }
                }
                break;
                
            case 'NEWSDATA':
                await logMessage('TOOL_CALL', `Fetching news data for: ${query}`);
                try {
                    toolResult = await fetchNewsData(query);
                    toolData = { source: 'NewsData.io', query: query };
                    await logMessage('TOOL_RESULT', `NewsData: Retrieved news articles`);
                } catch (error) {
                    await logMessage('TOOL_ERROR', `NewsData failed: ${error.message}. Asking LLM to decide next step.`);
                    // Let LLM decide what to do when NewsData fails
                    const fallbackDecisionPrompt = `The NewsData.io tool failed with error: "${error.message}" for the query "${query}".

As an intelligent agent, what should you do next?

**Available Options:**
- **WIKIPEDIA**: Try to find general information about this topic on Wikipedia (for concepts, background information)
- **DIRECT_ANSWER**: Use your existing knowledge to answer the query (when you have sufficient knowledge)
- **INFORM_USER**: Inform the user that current news data is not available (when no alternative makes sense)

Consider the original query and error, then respond with EXACTLY this JSON format:
{
  "action": "WIKIPEDIA",
  "reasoning": "Since the news API failed, I should look for general background information about this topic on Wikipedia."
}

Make sure your reasoning aligns with your chosen action.`;

                    console.log('🤖 [LLM DECISION] NewsData Failed - Asking LLM for Fallback Strategy');
                    console.log('📤 [LLM PROMPT] NewsData fallback decision prompt sent');
                    
                    const fallbackDecision = await callGeminiAPI(fallbackDecisionPrompt);
                    console.log('📨 [LLM RESPONSE] NewsData fallback decision:', fallbackDecision);
                    
                    const fallbackTool = extractFallbackChoice(fallbackDecision);
                    console.log('🧠 [LLM DECISION] NewsData Fallback Strategy:');
                    console.log('  🔄 Chosen fallback:', fallbackTool);
                    console.log('  💭 LLM reasoning:', fallbackDecision);
                    
                    await logMessage('FALLBACK_DECISION', `LLM chose: ${fallbackTool}. Reasoning: ${fallbackDecision}`);
                    
                    if (fallbackTool === 'WIKIPEDIA') {
                        try {
                            toolResult = await fetchWikipediaData(query);
                            toolData = { source: 'Wikipedia (LLM Fallback)', query: query };
                            await logMessage('TOOL_RESULT', `LLM-directed Wikipedia: Retrieved ${toolResult.length} characters`);
                        } catch (wikiError) {
                            toolResult = `Both NewsData and Wikipedia failed. NewsData error: ${error.message}. Wikipedia error: ${wikiError.message}`;
                            toolData = { source: 'Error Report', query: query };
                        }
                    } else if (fallbackTool === 'DIRECT_ANSWER') {
                        toolResult = `NewsData.io is currently unavailable (${error.message}). I'll use my existing knowledge to help with "${query}".`;
                        toolData = { source: 'LLM Direct Knowledge', query: query };
                    } else {
                        toolResult = `Current news data is not available for "${query}" due to: ${error.message}. Please try again later or rephrase your query.`;
                        toolData = { source: 'User Information', query: query };
                    }
                }
                break;
                
            case 'OPENMETEO':
                await logMessage('TOOL_CALL', `Fetching weather data for: ${query}`);
                try {
                    toolResult = await fetchWeatherData(query);
                    toolData = { source: 'Open-Meteo', query: query };
                    await logMessage('TOOL_RESULT', `Weather: Retrieved current conditions`);
                } catch (error) {
                    await logMessage('TOOL_ERROR', `Weather failed: ${error.message}. Asking LLM to decide next step.`);
                    // Let LLM decide what to do when Weather fails
                    const fallbackDecisionPrompt = `The Open-Meteo weather tool failed with error: "${error.message}" for the query "${query}".

As an intelligent agent, what should you do next?

Options:
1. WIKIPEDIA - Try to find general climate information for the location on Wikipedia
2. NEWSDATA - Try to find weather-related news for the location
3. DIRECT_ANSWER - Use your existing knowledge to provide general weather information
4. INFORM_USER - Inform the user that current weather data is not available

Consider the original query and error, then respond with ONLY the chosen option (WIKIPEDIA, NEWSDATA, DIRECT_ANSWER, or INFORM_USER) and briefly explain your reasoning.`;

                    console.log('🤖 [LLM DECISION] Weather Tool Failed - Asking LLM for Fallback Strategy');
                    console.log('📤 [LLM PROMPT] Weather fallback decision prompt sent');
                    
                    const fallbackDecision = await callGeminiAPI(fallbackDecisionPrompt);
                    console.log('📨 [LLM RESPONSE] Weather fallback decision:', fallbackDecision);
                    
                    const fallbackTool = extractWeatherFallbackChoice(fallbackDecision);
                    console.log('🧠 [LLM DECISION] Weather Fallback Strategy:');
                    console.log('  🔄 Chosen fallback:', fallbackTool);
                    console.log('  💭 LLM reasoning:', fallbackDecision);
                    
                    await logMessage('FALLBACK_DECISION', `LLM chose: ${fallbackTool}. Reasoning: ${fallbackDecision}`);
                    
                    if (fallbackTool === 'WIKIPEDIA') {
                        try {
                            // Extract location for Wikipedia search
                            const location = await extractLocationFromQuery(query);
                            const wikiQuery = `${location.name} climate weather`;
                            toolResult = await fetchWikipediaData(wikiQuery);
                            toolData = { source: 'Wikipedia (LLM Fallback)', query: wikiQuery };
                            await logMessage('TOOL_RESULT', `LLM-directed Wikipedia for climate: Retrieved ${toolResult.length} characters`);
                        } catch (wikiError) {
                            toolResult = `Weather data unavailable and Wikipedia fallback failed. Weather error: ${error.message}. Wikipedia error: ${wikiError.message}`;
                            toolData = { source: 'Error Report', query: query };
                        }
                    } else if (fallbackTool === 'NEWSDATA') {
                        try {
                            const location = await extractLocationFromQuery(query);
                            const newsQuery = `${location.name} weather forecast`;
                            toolResult = await fetchNewsData(newsQuery);
                            toolData = { source: 'NewsData.io (LLM Fallback)', query: newsQuery };
                            await logMessage('TOOL_RESULT', `LLM-directed NewsData for weather: Retrieved news articles`);
                        } catch (newsError) {
                            toolResult = `Weather data unavailable and news fallback failed. Weather error: ${error.message}. News error: ${newsError.message}`;
                            toolData = { source: 'Error Report', query: query };
                        }
                    } else if (fallbackTool === 'DIRECT_ANSWER') {
                        toolResult = `Current weather data is not available (${error.message}). I'll provide general information about weather patterns or climate for the location mentioned in "${query}".`;
                        toolData = { source: 'LLM Direct Knowledge', query: query };
                    } else {
                        toolResult = `Current weather data is not available for "${query}" due to: ${error.message}. Please try again later or check a reliable weather service directly.`;
                        toolData = { source: 'User Information', query: query };
                    }
                }
                break;
                
            default:
                throw new Error(`Unknown tool selected: ${selectedTool}`);
        }
        
        // Step 3: LLM Summarize
        await logMessage('SUMMARIZE', 'Processing tool result with Gemini Flash 2.0...');
        console.log('🤖 [LLM DECISION] Step 2: Content Summarization');
        console.log('📊 Data retrieved from', selectedTool + ':', toolResult ? `${toolResult.length} characters` : 'No data');
        
        // Ensure we have valid tool result
        if (!toolResult || toolResult.trim().length === 0) {
            toolResult = `No data was retrieved for the query "${query}". This might be due to API limitations or the specific nature of the query.`;
            console.log('⚠️ [WARNING] No data retrieved, using fallback message');
        }
        
        const summaryPrompt = `Here is the raw result from ${selectedTool} for the user query "${query}":

${toolResult}

Please summarize this information in simple, clear language suitable for learning.

Requirements:
- Write in plain text only (no markdown formatting)
- Write the summary as **bullet points**, starting each point on a **new line**.
- Make the summary educational and easy to understand
- Focus on the key information and main points
- If the data is incomplete or unavailable, acknowledge this in your response

Provide a comprehensive summary of the information:`;

        console.log('📤 [LLM PROMPT] Sending summarization prompt to Gemini Flash 2.0...');
        console.log('📝 Summary prompt preview:', summaryPrompt.substring(0, 200) + '...');
        
        let finalResponse;
        try {
            finalResponse = await callGeminiAPI(summaryPrompt);
            console.log('📨 [LLM RESPONSE] Summary response received:', finalResponse);
        } catch (error) {
            console.log('❌ [LLM ERROR] Summarization failed:', error.message);
            await logMessage('SUMMARIZE_ERROR', `Gemini API failed: ${error.message}`);
            // Fallback response
            finalResponse = `Unable to process the query "${query}" due to technical limitations. The selected data source (${selectedTool}) may not have sufficient information or there may be API connectivity issues.`;
            console.log('🔄 [FALLBACK] Using fallback summary response');
        }
        
        const summary = cleanResponseText(finalResponse);
        console.log('🧠 [LLM DECISION] Final Summary Generated:');
        console.log('  📄 Summary length:', summary.length, 'characters');
        console.log('  📋 Summary preview:', summary.substring(0, 150) + (summary.length > 150 ? '...' : ''));
        
        await logMessage('SUMMARIZE_RESULT', `Generated summary`);
        
        // Debug: Check what we have before creating result
        console.log('Before creating final result:');
        console.log('- query:', query, typeof query);
        console.log('- selectedTool:', selectedTool, typeof selectedTool);
        console.log('- summary:', summary);
        console.log('- toolData:', toolData);
        
        // Final Result - ensure all fields are properly defined
        const result = {
            query: query,
            source: selectedTool,
            summary: summary,
            toolData: toolData
        };
        
        console.log('✅ [WORKFLOW COMPLETE] PolyTutor Agent Execution Finished');
        console.log('📊 Final Result Summary:');
        console.log('  🎯 Original Query:', query);
        console.log('  🔧 Tool Used:', selectedTool);
        console.log('  📝 Summary Generated:', summary ? 'Yes' : 'No');
        console.log('  📏 Summary Length:', summary ? summary.length + ' characters' : '0 characters');
        console.log('  ⏱️ Total LLM Decisions Made:', selectedTool ? '2+ decisions' : 'Error occurred');
        
        await logMessage('FINAL_RESULT', 'Multi-source agent execution completed successfully', result);
        
        return result;
        
    } catch (error) {
        await logMessage('ERROR', `Agent execution failed: ${error.message}`);
        throw error;
    }
}

async function callGeminiAPI(prompt) {
    if (GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY_HERE') {
        throw new Error('Please set your Gemini API key in background.js');
    }
    
    const requestBody = {
        contents: [
            {
                role: "user",
                parts: [{ text: prompt }]
            }
        ]
    };
    
    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Gemini API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }
    
    const data = await response.json();
    
    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
        throw new Error('Invalid response format from Gemini API');
    }
    
    const rawText = data.candidates[0].content.parts[0].text;
    return cleanResponseText(rawText);
}

function cleanResponseText(text) {
    if (!text) return '';
    
    return text
        // Remove markdown formatting
        .replace(/\*\*(.*?)\*\*/g, '$1')  // Remove **bold**
        .replace(/\*(.*?)\*/g, '$1')      // Remove *italic*
        .replace(/_{2,}(.*?)_{2,}/g, '$1') // Remove __underline__
        .replace(/`{1,3}(.*?)`{1,3}/g, '$1') // Remove `code` and ```code blocks```
        .replace(/^\s*#{1,6}\s*/gm, '')   // Remove markdown headers
        .replace(/^\s*[-*+]\s+/gm, '• ')  // Convert markdown lists to bullet points
        .replace(/^\s*\d+\.\s+/gm, '')    // Remove numbered list formatting (but keep content)
        
        // Clean up special characters and formatting
        .replace(/[""]/g, '"')            // Replace curly quotes
        .replace(/['']/g, "'")            // Replace curly apostrophes
        .replace(/…/g, '...')             // Replace ellipsis
        .replace(/–/g, '-')               // Replace en-dash
        .replace(/—/g, ' - ')             // Replace em-dash
        .replace(/\u00A0/g, ' ')          // Replace non-breaking spaces
        
        // Clean up excessive whitespace
        .replace(/\n{3,}/g, '\n\n')       // Remove excessive line breaks
        .replace(/[ \t]{2,}/g, ' ')       // Remove excessive spaces/tabs
        .replace(/^\s+|\s+$/g, '')        // Trim whitespace
        
        // Remove common formatting artifacts (but keep SUMMARY: and QUIZ: for parsing)
        // .replace(/^\s*Summary:?\s*/i, '') // Keep Summary: prefix for parsing
        // .replace(/^\s*Questions?:?\s*/i, '') // Keep Questions: prefix for parsing
        .replace(/\[.*?\]/g, '')          // Remove [bracketed] content
        .replace(/\(.*?\)/g, '')          // Remove (parenthetical) content that might be formatting
        .replace(/\s+/g, ' ')             // Normalize all whitespace to single spaces
        .trim();
}

// Tool Functions
async function fetchWikipediaData(query) {
    console.log('🔍 [WIKIPEDIA] Starting robust search for:', query);
    
    // Step 1: Clean the query for better search results
    const cleanedQuery = cleanWikipediaQuery(query);
    console.log('🧹 [WIKIPEDIA] Cleaned query:', cleanedQuery);
    
    try {
        // Step 2: Search for the most relevant Wikipedia page
        const searchTitle = await searchWikipediaPage(cleanedQuery);
        console.log('📄 [WIKIPEDIA] Found page title:', searchTitle);
        
        // Step 3: Fetch the summary for the found page
        const summary = await fetchWikipediaSummary(searchTitle);
        console.log('📖 [WIKIPEDIA] Successfully retrieved summary:', summary.length, 'characters');
        
        return summary;
        
    } catch (error) {
        console.log('❌ [WIKIPEDIA] Search and fetch failed:', error.message);
        throw error;
    }
}

function cleanWikipediaQuery(query) {
    // Remove common question prefixes to improve search accuracy
    let cleaned = query.trim();
    
    // Remove question prefixes (case insensitive)
    const prefixes = [
        'what is', 'what are', 'what was', 'what were',
        'explain', 'tell me about', 'describe',
        'how does', 'how do', 'how did', 'how to',
        'why is', 'why are', 'why was', 'why were',
        'when is', 'when was', 'when did',
        'where is', 'where was', 'where did'
    ];
    
    for (const prefix of prefixes) {
        const regex = new RegExp(`^${prefix}\\s+`, 'i');
        if (regex.test(cleaned)) {
            cleaned = cleaned.replace(regex, '');
            console.log('🎯 [WIKIPEDIA] Removed prefix "' + prefix + '", new query:', cleaned);
            break;
        }
    }
    
    // Remove trailing question marks and punctuation
    cleaned = cleaned.replace(/[?!.]*$/, '');
    
    // Trim extra whitespace
    cleaned = cleaned.trim();
    
    return cleaned;
}

async function searchWikipediaPage(query) {
    console.log('🔎 [WIKIPEDIA] Searching for pages matching:', query);
    
    const searchUrl = `${WIKIPEDIA_SEARCH_API_URL}&srsearch=${encodeURIComponent(query)}&srlimit=5`;
    console.log('📡 [WIKIPEDIA] Search URL:', searchUrl);
    
    const response = await fetch(searchUrl);
    
    if (!response.ok) {
        throw new Error(`Wikipedia search API error: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('📊 [WIKIPEDIA] Search response:', data);
    
    if (!data.query || !data.query.search || data.query.search.length === 0) {
        throw new Error(`Wikipedia page not found for: ${query}`);
    }
    
    // Get the top search result
    const topResult = data.query.search[0];
    console.log('🏆 [WIKIPEDIA] Top search result:', topResult);
    
    return topResult.title;
}

async function fetchWikipediaSummary(title) {
    console.log('📋 [WIKIPEDIA] Fetching summary for page:', title);
    
    // Use the REST API to get the page summary
    const summaryUrl = `${WIKIPEDIA_API_URL}${encodeURIComponent(title)}`;
    console.log('🌐 [WIKIPEDIA] Summary URL:', summaryUrl);
    
    const response = await fetch(summaryUrl);
    
    if (!response.ok) {
        if (response.status === 404) {
            throw new Error(`Wikipedia page not found for title: ${title}`);
        }
        throw new Error(`Wikipedia summary API error: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('📑 [WIKIPEDIA] Summary data received:', Object.keys(data));
    
    if (!data.extract) {
        throw new Error('No content found in Wikipedia summary response');
    }
    
    // Log the successful fetch for storage
    await logMessage('WIKIPEDIA_SUCCESS', `Found: "${title}" - ${data.extract.length} characters`);
    
    return data.extract;
}

async function fetchNewsData(query) {
    // Check if API key is properly configured
    if (!NEWSDATA_API_KEY || NEWSDATA_API_KEY === 'YOUR_NEWSDATA_API_KEY_HERE' || NEWSDATA_API_KEY.length < 10) {
        throw new Error('NewsData.io API key not configured. Please add your API key to background.js');
    }
    
    // Improve search terms for better results
    let searchQuery = query;
    if (query.toLowerCase().includes('national award')) {
        searchQuery = 'national award winner';
    } else if (query.toLowerCase().includes('prime minister')) {
        searchQuery = 'prime minister India';
    }
    
    const url = `${NEWSDATA_API_URL}?apikey=${NEWSDATA_API_KEY}&q=${encodeURIComponent(searchQuery)}&language=en&size=10`;
    
    console.log('News API URL (without key):', url.replace(NEWSDATA_API_KEY, '[API_KEY]'));
    
    const response = await fetch(url);
    
    if (!response.ok) {
        let errorMessage = `NewsData API error: ${response.status}`;
        
        if (response.status === 401) {
            errorMessage = 'NewsData.io API key is invalid or expired. Please check your API key.';
        } else if (response.status === 429) {
            errorMessage = 'NewsData.io API rate limit exceeded. Please try again later.';
        } else if (response.status === 403) {
            errorMessage = 'NewsData.io API access forbidden. Please check your subscription.';
        }
        
        const errorText = await response.text().catch(() => '');
        console.error('NewsData API error:', response.status, errorText);
        throw new Error(errorMessage);
    }
    
    const data = await response.json();
    console.log('News API response status:', data.status);
    
    if (!data.results || data.results.length === 0) {
        throw new Error(`No recent news articles found for "${query}"`);
    }
    
    // Format the news results
    let newsContent = `Latest news about "${query}":\n\n`;
    data.results.slice(0, 5).forEach((article, index) => {
        newsContent += `${index + 1}. ${article.title}\n`;
        if (article.description) {
            newsContent += `   ${article.description}\n`;
        }
        if (article.pubDate) {
            newsContent += `   Published: ${new Date(article.pubDate).toLocaleDateString()}\n`;
        }
        if (article.source_id) {
            newsContent += `   Source: ${article.source_id}\n`;
        }
        newsContent += '\n';
    });
    
    return newsContent;
}

async function fetchWeatherData(query) {
    try {
        // First, extract location from query or use geocoding
        const location = await extractLocationFromQuery(query);
        
        const url = `${OPENMETEO_API_URL}?latitude=${location.lat}&longitude=${location.lon}&current_weather=true&hourly=temperature_2m,relative_humidity_2m,weather_code&timezone=auto`;
        
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Weather API error: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.current_weather) {
            throw new Error('No weather data available');
        }
        
        // Format weather information
        const weather = data.current_weather;
        const weatherDescription = getWeatherDescription(weather.weathercode);
        
        let weatherContent = `Current weather for ${location.name}:\n\n`;
        weatherContent += `Temperature: ${weather.temperature}°C\n`;
        weatherContent += `Condition: ${weatherDescription}\n`;
        weatherContent += `Wind Speed: ${weather.windspeed} km/h\n`;
        weatherContent += `Time: ${new Date(weather.time).toLocaleString()}\n\n`;
        
        // Add hourly forecast for next 6 hours
        if (data.hourly) {
            weatherContent += `6-Hour Forecast:\n`;
            for (let i = 0; i < 6 && i < data.hourly.temperature_2m.length; i++) {
                const time = new Date(data.hourly.time[i]).toLocaleTimeString();
                const temp = data.hourly.temperature_2m[i];
                const humidity = data.hourly.relative_humidity_2m[i];
                weatherContent += `${time}: ${temp}°C, Humidity: ${humidity}%\n`;
            }
        }
        
        return weatherContent;
        
    } catch (error) {
        throw new Error(`Weather data fetch failed: ${error.message}`);
    }
}

async function extractLocationFromQuery(query) {
    // Check if query contains common city names or location indicators
    const locationKeywords = ['weather in', 'temperature in', 'forecast for', 'weather at', 'temperature of'];
    let locationName = query;
    
    // Extract location from query
    for (const keyword of locationKeywords) {
        if (query.toLowerCase().includes(keyword)) {
            locationName = query.toLowerCase().replace(keyword, '').trim();
            // Remove common trailing words
            locationName = locationName.replace(/\s+(today|now|currently)$/i, '').trim();
            break;
        }
    }
    
    // Try to extract city name more intelligently
    if (locationName === query || locationName.length < 3) {
        // Look for city names in the query
        const words = query.split(' ');
        const commonCities = ['bangalore', 'mumbai', 'delhi', 'chennai', 'kolkata', 'hyderabad', 'pune', 'london', 'paris', 'tokyo', 'new york', 'singapore', 'dubai'];
        
        for (const word of words) {
            if (commonCities.includes(word.toLowerCase())) {
                locationName = word;
                break;
            }
        }
        
        // If still no location found, default to Bangalore for Indian queries
        if (locationName === query || locationName.length < 3) {
            locationName = 'Bangalore';
        }
    }
    
    console.log('Extracted location name:', locationName);
    
    // Use geocoding to get coordinates
    return await geocodeLocation(locationName);
}

async function geocodeLocation(locationName) {
    const url = `${GEOCODING_API_URL}?q=${encodeURIComponent(locationName)}&format=json&limit=1`;
    
    console.log('Geocoding URL:', url);
    
    const response = await fetch(url);
    
    if (!response.ok) {
        throw new Error(`Geocoding API error: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('Geocoding response:', data);
    
    if (!data || data.length === 0) {
        // Fallback to Bangalore coordinates for Indian queries
        return {
            name: locationName || 'Bangalore',
            lat: 12.9716,
            lon: 77.5946
        };
    }
    
    const location = data[0];
    
    // Better name extraction - use the original location name if available
    let displayName = locationName;
    if (location.display_name) {
        // Try to get the city name from display_name, but fallback to original
        const nameParts = location.display_name.split(',');
        displayName = nameParts[0].trim() || locationName;
    }
    
    const result = {
        name: displayName,
        lat: parseFloat(location.lat),
        lon: parseFloat(location.lon)
    };
    
    console.log('Final geocoded location:', result);
    return result;
}



// Helper Functions
function parseToolPlan(planResponse) {
    if (!planResponse || typeof planResponse !== 'string') {
        console.error('Invalid plan response:', planResponse);
        return { tool: 'WIKIPEDIA', reasoning: 'Failed to parse LLM response, defaulting to Wikipedia' };
    }
    
    console.log('Parsing tool plan from:', planResponse);
    
    try {
        // Clean the response first - remove common prefixes like "json", "```json", etc.
        let cleanResponse = planResponse.trim();
        cleanResponse = cleanResponse.replace(/^(json|```json|```)\s*/i, '');
        cleanResponse = cleanResponse.replace(/```\s*$/i, '');
        
        console.log('🧹 [DEBUG] Cleaned response:', cleanResponse);
        
        // Try to extract JSON from the cleaned response
        const jsonMatch = cleanResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            console.log('🔍 [DEBUG] Found JSON match:', jsonMatch[0]);
            
            // Try to fix common JSON issues - escape unescaped quotes in values
            let jsonString = jsonMatch[0];
            
            // More robust approach: extract tool and reasoning manually if JSON parsing fails
            try {
                const parsed = JSON.parse(jsonString);
                if (parsed.tool && parsed.reasoning) {
                    console.log('✅ [DEBUG] Successfully parsed JSON tool plan');
                    return {
                        tool: parsed.tool.toUpperCase(),
                        reasoning: parsed.reasoning
                    };
                }
            } catch (jsonError) {
                console.log('🔧 [DEBUG] JSON parse failed, trying manual extraction');
                
                // Manual extraction as fallback
                const toolMatch = jsonString.match(/"tool"\s*:\s*"([^"]+)"/);
                const reasoningMatch = jsonString.match(/"reasoning"\s*:\s*"([^"]*(?:"[^"]*"[^"]*)*[^"]*)"/);
                
                if (toolMatch && reasoningMatch) {
                    console.log('✅ [DEBUG] Successfully extracted via manual parsing');
                    return {
                        tool: toolMatch[1].toUpperCase(),
                        reasoning: reasoningMatch[1]
                    };
                }
                
                // Alternative approach: extract between quotes more carefully
                const lines = jsonString.split('\n');
                let tool = '';
                let reasoning = '';
                
                for (const line of lines) {
                    if (line.includes('"tool"') && line.includes(':')) {
                        const toolExtract = line.match(/"tool"\s*:\s*"([^"]+)"/);
                        if (toolExtract) tool = toolExtract[1];
                    }
                    if (line.includes('"reasoning"') && line.includes(':')) {
                        // Extract everything after "reasoning": " until the end of the object
                        const reasoningStart = line.indexOf('"reasoning"');
                        if (reasoningStart !== -1) {
                            const colonIndex = line.indexOf(':', reasoningStart);
                            if (colonIndex !== -1) {
                                let reasoningPart = line.substring(colonIndex + 1).trim();
                                if (reasoningPart.startsWith('"')) {
                                    reasoningPart = reasoningPart.substring(1);
                                }
                                if (reasoningPart.endsWith('"') || reasoningPart.endsWith('"}')) {
                                    reasoningPart = reasoningPart.replace(/["}]*$/, '');
                                }
                                reasoning = reasoningPart;
                            }
                        }
                    }
                }
                
                if (tool && reasoning) {
                    console.log('✅ [DEBUG] Successfully extracted via line-by-line parsing');
                    return {
                        tool: tool.toUpperCase(),
                        reasoning: reasoning
                    };
                }
                
                throw jsonError; // Re-throw the original error if manual extraction fails
            }
        }
    } catch (error) {
        console.log('❌ [DEBUG] All JSON parsing methods failed, trying text extraction:', error);
        console.log('📝 [DEBUG] Original response was:', planResponse);
    }
    
    // Fallback: extract from text if JSON parsing fails
    const response = planResponse.toUpperCase();
    let tool = 'WIKIPEDIA';
    
    if (response.includes('NEWSDATA') || response.includes('NEWS')) {
        tool = 'NEWSDATA';
    } else if (response.includes('OPENMETEO') || response.includes('WEATHER')) {
        tool = 'OPENMETEO';
    } else if (response.includes('WIKIPEDIA')) {
        tool = 'WIKIPEDIA';
    }
    
    return {
        tool: tool,
        reasoning: planResponse // Use full response as reasoning if we can't parse properly
    };
}



function extractFallbackChoice(fallbackResponse) {
    if (!fallbackResponse || typeof fallbackResponse !== 'string') {
        console.error('Invalid fallback response:', fallbackResponse);
        return 'INFORM_USER';
    }
    
    console.log('Extracting fallback choice from:', fallbackResponse);
    
    try {
        // Try to extract JSON from the response
        const jsonMatch = fallbackResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.action) {
                return parsed.action.toUpperCase();
            }
        }
    } catch (error) {
        console.log('JSON parsing failed for fallback, trying text extraction:', error);
    }
    
    // Fallback: extract from text if JSON parsing fails
    const response = fallbackResponse.toUpperCase();
    
    // Use word boundaries to avoid partial matches
    if (/\bWIKIPEDIA\b/.test(response)) {
        console.log('✅ [DEBUG] Found WIKIPEDIA in NewsData fallback response');
        return 'WIKIPEDIA';
    } else if (/\bDIRECT_?ANSWER\b/.test(response)) {
        console.log('✅ [DEBUG] Found DIRECT_ANSWER in NewsData fallback response');
        return 'DIRECT_ANSWER';
    } else if (/\bINFORM_?USER\b/.test(response)) {
        console.log('✅ [DEBUG] Found INFORM_USER in NewsData fallback response');
        return 'INFORM_USER';
    } else {
        console.log('❌ [DEBUG] No clear NewsData fallback choice found, defaulting to INFORM_USER');
        return 'INFORM_USER';
    }
}

function extractWikipediaFallbackChoice(fallbackResponse) {
    if (!fallbackResponse || typeof fallbackResponse !== 'string') {
        console.error('Invalid Wikipedia fallback response:', fallbackResponse);
        return 'INFORM_USER';
    }
    
    console.log('🔍 [DEBUG] Extracting Wikipedia fallback choice from:', fallbackResponse);
    
    try {
        // Try to extract JSON from the response first
        const jsonMatch = fallbackResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.action) {
                console.log('✅ [DEBUG] Found JSON action:', parsed.action);
                return parsed.action.toUpperCase();
            }
        }
    } catch (error) {
        console.log('🔄 [DEBUG] JSON parsing failed, trying text extraction:', error);
    }
    
    // Fallback: extract from text if JSON parsing fails
    const response = fallbackResponse.toUpperCase();
    
    // Use word boundaries to avoid partial matches
    if (/\bDIRECT_?ANSWER\b/.test(response)) {
        console.log('✅ [DEBUG] Found DIRECT_ANSWER in response');
        return 'DIRECT_ANSWER';
    } else if (/\bNEWSDATA\b/.test(response) || /\bNEWS\b/.test(response)) {
        console.log('✅ [DEBUG] Found NEWSDATA/NEWS in response');
        return 'NEWSDATA';
    } else if (/\bINFORM_?USER\b/.test(response)) {
        console.log('✅ [DEBUG] Found INFORM_USER in response');
        return 'INFORM_USER';
    } else {
        console.log('❌ [DEBUG] No clear Wikipedia fallback choice found, defaulting to INFORM_USER');
        return 'INFORM_USER';
    }
}

function extractWeatherFallbackChoice(fallbackResponse) {
    if (!fallbackResponse || typeof fallbackResponse !== 'string') {
        console.error('Invalid Weather fallback response:', fallbackResponse);
        return 'INFORM_USER';
    }
    
    console.log('Extracting Weather fallback choice from:', fallbackResponse);
    
    try {
        // Try to extract JSON from the response
        const jsonMatch = fallbackResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.action) {
                return parsed.action.toUpperCase();
            }
        }
    } catch (error) {
        console.log('JSON parsing failed for weather fallback, trying text extraction:', error);
    }
    
    // Fallback: extract from text if JSON parsing fails
    const response = fallbackResponse.toUpperCase();
    
    // Use word boundaries to avoid partial matches
    if (/\bWIKIPEDIA\b/.test(response)) {
        console.log('✅ [DEBUG] Found WIKIPEDIA in weather fallback response');
        return 'WIKIPEDIA';
    } else if (/\bDIRECT_?ANSWER\b/.test(response)) {
        console.log('✅ [DEBUG] Found DIRECT_ANSWER in weather fallback response');
        return 'DIRECT_ANSWER';
    } else if (/\bNEWSDATA\b/.test(response) || /\bNEWS\b/.test(response)) {
        console.log('✅ [DEBUG] Found NEWSDATA/NEWS in weather fallback response');
        return 'NEWSDATA';
    } else if (/\bINFORM_?USER\b/.test(response)) {
        console.log('✅ [DEBUG] Found INFORM_USER in weather fallback response');
        return 'INFORM_USER';
    } else {
        console.log('❌ [DEBUG] No clear Weather fallback choice found, defaulting to INFORM_USER');
        return 'INFORM_USER';
    }
}



function getWeatherDescription(weatherCode) {
    const weatherCodes = {
        0: 'Clear sky',
        1: 'Mainly clear',
        2: 'Partly cloudy',
        3: 'Overcast',
        45: 'Foggy',
        48: 'Depositing rime fog',
        51: 'Light drizzle',
        53: 'Moderate drizzle',
        55: 'Dense drizzle',
        61: 'Slight rain',
        63: 'Moderate rain',
        65: 'Heavy rain',
        71: 'Slight snow',
        73: 'Moderate snow',
        75: 'Heavy snow',
        80: 'Slight rain showers',
        81: 'Moderate rain showers',
        82: 'Violent rain showers',
        95: 'Thunderstorm',
        96: 'Thunderstorm with hail',
        99: 'Thunderstorm with heavy hail'
    };
    
    return weatherCodes[weatherCode] || 'Unknown weather condition';
}

async function logMessage(stage, message, data = null) {
    const logEntry = {
        timestamp: Date.now(),
        stage: stage,
        message: message
    };
    
    if (data) {
        logEntry.data = data;
    }
    
    agentLogs.push(logEntry);
    
    // Save to storage
    try {
        await chrome.storage.local.set({ agentLogs: agentLogs });
    } catch (error) {
        console.error('Error saving logs:', error);
    }
    
    console.log(`[${stage}] ${message}`, data || '');
}

// Handle extension lifecycle
chrome.runtime.onSuspend.addListener(() => {
    // Clean up any resources if needed
    console.log('Background script suspending...');
});

// Initialize on first load
initializeLogs();