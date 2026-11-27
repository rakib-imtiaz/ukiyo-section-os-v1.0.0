// Shows the version and whether a connect run is in progress. Reads nothing else.
document.getElementById('version').textContent = `Version ${chrome.runtime.getManifest().version}`;

chrome.runtime.sendMessage({ type: 'status' }, (answer) => {
  if (chrome.runtime.lastError || !answer) return;
  const status = document.getElementById('status');
  status.textContent = answer.busy
    ? 'Connecting a store right now. Follow along in the Shopify tab it opened.'
    : 'Idle. Start from the "Your store" page on app.getvibeport.com.';
  status.hidden = false;
});
