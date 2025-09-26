// API Configuration Template
// Copy this file to 'config.env.js' and add your actual API keys

const API_CONFIG = {
    // Google Gemini API Key
    // Get your key from: https://makersuite.google.com/app/apikey
    GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY_HERE',
    
    // NewsData.io API Key  
    // Get your key from: https://newsdata.io/api-key
    NEWSDATA_API_KEY: 'YOUR_NEWSDATA_API_KEY_HERE'
};

// Export configuration for use in background.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = API_CONFIG;
} else {
    // For Chrome extension context
    window.API_CONFIG = API_CONFIG;
}