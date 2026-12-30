import { failure } from '../shared/protocol';
// Content capture is installed only following a user gesture.
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if (sender.id!==chrome.runtime.id || msg?.target!=='content') return;
  respond(failure('Capture is not available yet.'));
});
