# PolyTutor - Agentic Chrome Extension

A sophisticated Chrome extension that implements an intelligent learning agent using Google's Gemini Flash 2.0 API with three different data sources. The agent autonomously decides which data source to use based on your query, then creates educational summaries with comprehensive console logging for transparency.

## 🤖 How the Multi-Source Agentic Flow Works

The extension implements a sophisticated agentic workflow with three data sources:

1. **LLM Planning**: Gemini Flash 2.0 analyzes your query and intelligently chooses between:
   - **📚 Wikipedia**: For general knowledge, historical topics, concepts, definitions
   - **📰 NewsData.io**: For current affairs, recent events, latest news  
   - **🌤️ Open-Meteo**: For real-time weather information and forecasts

2. **Tool Selection**: Based on keywords in your query:
   - Current/News: "today", "current", "latest", "recent", "this week", "news"
   - Weather: "weather", "temperature", "forecast", "climate", city names
   - General: Everything else defaults to Wikipedia

3. **Tool Execution**: Fetches real-time data from the selected API
4. **LLM Summarization**: Creates educational summary with quiz questions and answers
5. **Complete Logging**: Every decision and step is logged for transparency

## 🚀 Features

- **🧠 Intelligent Source Selection**: AI automatically chooses the best data source for your query
- **📚 Wikipedia Integration**: Comprehensive knowledge base for general topics
- **📰 Real-time News**: Latest current affairs via NewsData.io API
- **🌤️ Live Weather**: Real-time weather data and forecasts via Open-Meteo API
- **🎯 Smart Query Processing**: Understands natural language queries
- **📝 Educational Summaries**: Creates clear, simple explanations from any source
- **❓ Interactive Quiz**: Generates 2 quiz questions with answers
- **📊 Complete Logging**: Tracks every decision and API call
- **🎨 Beautiful UI**: Modern, responsive interface
- **💾 Persistent Storage**: Remembers your last query and maintains logs

## 📋 Prerequisites

1. **Gemini API Key**: Get your free API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
2. **NewsData.io API Key**: Get your free API key from [NewsData.io](https://newsdata.io/register) (optional - for news queries)
3. **Chrome Browser**: Version 88+ (Manifest V3 support)

## 🛠️ Installation Instructions

### Step 1: Setup API Keys (Secure Configuration)
1. **Copy the configuration template**:
   ```bash
   copy config.env.example.js config.env.js
   ```

2. **Edit `config.env.js`** with your actual API keys:
   ```javascript
   window.CONFIG = {
       GEMINI_API_KEY: 'your-actual-gemini-api-key-here',
       NEWSDATA_API_KEY: 'your-actual-newsdata-api-key-here' // Optional
   };
   ```

3. **Important Security Notes**:
   - Never commit `config.env.js` to version control (it's in .gitignore)
   - Keep `config.env.example.js` as a template for others
   - NewsData.io API key is optional - news queries fallback to Wikipedia if not provided

### Step 2: Load Extension
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right)
3. Click "Load unpacked"
4. Select the folder containing these extension files
5. The extension should appear in your extensions list as "PolyTutor"

### Step 3: Pin Extension (Optional)
1. Click the extensions icon (puzzle piece) in Chrome toolbar
2. Pin "PolyTutor" for easy access

## 🎯 Usage

1. **Click the extension icon** in Chrome toolbar
2. **Enter any query** using natural language:
   - 📚 General knowledge: "How does quantum computing work?"
   - 📰 Current news: "Latest developments in AI today"
   - 🌤️ Weather: "Weather forecast for Tokyo"
3. **Click "Run Agent"** and watch the AI intelligently choose the best data source
4. **View results**:
   - See which data source was selected
   - Read the educational summary with source information
5. **Check console logs** (F12 → Console) - see exactly how the agent made its decisions at every step

## 🔧 Technical Architecture

### Files Structure
```
agentic-learning-extension/
├── manifest.json          # Extension configuration (Manifest V3)
├── popup.html            # User interface with subtle color scheme
├── popup.js              # Frontend logic and UI handling
├── background.js         # Service worker with agent orchestration
├── config.env.example.js # Template for API configuration
├── config.env.js         # Your API keys (excluded from git)
├── .gitignore           # Excludes sensitive files
└── README.md            # This documentation
```

### API Integrations
- **Gemini Flash 2.0**: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent`
- **Wikipedia REST API**: `https://en.wikipedia.org/api/rest_v1/page/summary/`
- **NewsData.io API**: `https://newsdata.io/api/1/news`
- **Open-Meteo Weather API**: `https://api.open-meteo.com/v1/forecast`
- **OpenStreetMap Geocoding**: `https://nominatim.openstreetmap.org/search`

### Data Flow
1. User query → Popup → Background Service Worker
2. Background → Gemini API (intelligent source selection)
3. Background → Selected API (Wikipedia/NewsData/Weather)
4. Background → Gemini API (summarization + quiz generation)
5. Results → Chrome Storage → Popup Display with source info

## 📊 Comprehensive Console Logging

The extension provides detailed console logging for complete transparency of LLM decision-making:

### Log Categories:
- **🚀 INIT**: Agent startup and query processing
- **🧠 PLAN**: LLM's intelligent source selection reasoning
- **🔧 TOOL_CALL**: API calls to Wikipedia/NewsData/Weather with parameters
- **✅ TOOL_RESULT**: Data retrieval results and status
- **📝 SUMMARIZE**: Content summarization process
- **🎯 FINAL_RESULT**: Complete results with source attribution
- **❌ ERROR**: Errors with automatic fallback handling
- **🔄 FALLBACK**: Wikipedia Search API fallback for failed page requests

### Accessing Logs:
1. **Open Chrome DevTools**: Press F12 or right-click → Inspect
2. **Go to Console tab**: View real-time agent decisions
3. **Logs persist**: All decisions tracked throughout the session
4. **Color-coded**: Easy identification of different log types

### Example Log Flow:
```
🚀 INIT: Starting agentic workflow for: "quantum computing"
🧠 PLAN: LLM selected Wikipedia for general knowledge query
🔧 TOOL_CALL: Fetching Wikipedia page: "Quantum_computing"
✅ TOOL_RESULT: Successfully retrieved Wikipedia content (1,247 chars)
📝 SUMMARIZE: Creating educational summary with LLM
🎯 FINAL_RESULT: Educational content ready with source info
```

## 🛡️ Privacy & Security

- **Local Storage**: All data stored locally in Chrome
- **No Data Collection**: Extension doesn't collect or transmit personal data
- **API Keys**: Stored locally, never transmitted except to intended APIs
- **Permissions**: Minimal required permissions only

## 🔍 Troubleshooting

### Common Issues

**"Failed to load API configuration"**
- Ensure `config.env.js` exists and contains valid API keys
- Check that the file structure matches `config.env.example.js`
- Verify the file is in the same directory as other extension files

**"Please check your API keys"**
- Verify your Gemini API key is valid at [Google AI Studio](https://aistudio.google.com/app/apikey)
- Ensure the API key has sufficient quota remaining
- Check that NewsData.io key is valid (if provided)

**"Wikipedia page not found"**
- The extension automatically uses Wikipedia Search API as fallback
- Try more specific or commonly used terms
- Check console logs to see the search fallback process

**Extension not loading**
- Ensure all files including `config.env.js` are in the extension directory
- Check Chrome developer console for configuration errors
- Verify Manifest V3 compatibility (Chrome 88+)
- Reload the extension after making configuration changes

**No response from agent**
- Check your internet connection
- Open console (F12) to see detailed error messages
- Verify API quotas haven't been exceeded
- Check the comprehensive logging for exact failure points

### Security Troubleshooting

**"config.env.js not found"**
- Copy `config.env.example.js` to `config.env.js`
- Add your actual API keys to the new file
- Never commit the actual config file to version control

**API key exposure concerns**
- The `config.env.js` file is excluded from git via `.gitignore`
- API keys are loaded at runtime and not hardcoded in source
- Use the template system for secure development

## 🚀 Advanced Usage

### Customizing Prompts
You can modify the prompts in `background.js` to change agent behavior:
- `planPrompt`: Modify decision-making logic
- `summaryPrompt`: Adjust summary style
- `quizPrompt`: Change quiz format or difficulty

### Adding New Tools
The architecture supports additional tools:
1. Add new API functions in `background.js`
2. Update the planning prompt to consider new tools
3. Add appropriate error handling and logging

## 📝 Example Queries to Try

### 📚 Wikipedia Queries (General Knowledge)
- "How does quantum computing work?"
- "Explain photosynthesis process"
- "History of artificial intelligence"
- "What is blockchain technology?"

### 📰 News Queries (Current Affairs)
- "Latest news about climate change"
- "Current developments in AI today"
- "Recent space exploration news"
- "What's happening with electric vehicles this week?"

### 🌤️ Weather Queries
- "Weather forecast for London"
- "Current temperature in Tokyo"
- "Weather conditions in New York"
- "Climate forecast for Paris"

## 🤝 Contributing

This extension is designed as a complete, working example. Feel free to:
- Fork and modify for your needs
- Add new features or tools
- Improve the UI/UX
- Optimize the agent's decision-making

## 📄 License

This project is provided as-is for educational and development purposes. Please ensure compliance with Google's API terms of service and Chrome Web Store policies if you plan to distribute.

---

**Happy Learning! 🎓**