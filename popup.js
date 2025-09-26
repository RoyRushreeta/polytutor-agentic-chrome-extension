// DOM elements
const queryInput = document.getElementById('queryInput');
const runButton = document.getElementById('runButton');
const statusDiv = document.getElementById('status');
const resultsDiv = document.getElementById('results');
const sourceContent = document.getElementById('sourceContent');
const summaryContent = document.getElementById('summaryContent');

// Event listeners
runButton.addEventListener('click', runAgent);

// Load saved query on popup open
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['lastQuery'], (result) => {
        if (result.lastQuery) {
            queryInput.value = result.lastQuery;
        }
    });
    
    // Add Enter key support
    queryInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            runAgent();
        }
    });
});

async function runAgent() {
    const query = queryInput.value.trim();
    
    if (!query) {
        setStatus('Please enter a query', 'error');
        return;
    }
    
    // Save query for next time
    chrome.storage.local.set({ lastQuery: query });
    
    // Disable button and show loading
    runButton.disabled = true;
    setStatus('🤖 Multi-source agent is working...', 'loading');
    hideResults();
    
    try {
        // Send message to background script
        const response = await chrome.runtime.sendMessage({
            action: 'runAgent',
            query: query
        });
        
        if (response.success) {
            setStatus('✅ Multi-source agent completed successfully!', 'success');
            displayResults(response.result);
        } else {
            setStatus(`❌ Error: ${response.error}`, 'error');
        }
    } catch (error) {
        setStatus(`❌ Error: ${error.message}`, 'error');
        console.error('Agent execution error:', error);
    } finally {
        runButton.disabled = false;
    }
}

function setStatus(message, type = '') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
}

function displayResults(result) {
    // Display source information
    const sourceIcons = {
        'WIKIPEDIA': '📚',
        'NEWSDATA': '📰',
        'OPENMETEO': '🌤️'
    };
    
    const sourceIcon = sourceIcons[result.source] || '📡';
    sourceContent.innerHTML = `
        <strong>${sourceIcon} ${result.source}</strong><br>
        <small>Query: "${result.query}"</small>
    `;
    
    // Display summary
    summaryContent.textContent = result.summary || 'No summary available';
    
    resultsDiv.style.display = 'block';
}

function hideResults() {
    resultsDiv.style.display = 'none';
}



function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Handle messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateStatus') {
        setStatus(request.message, request.type || '');
    }
});

