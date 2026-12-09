const { contextBridge, ipcRenderer } = require('electron');
const call = (c, a) => ipcRenderer.invoke(c, a);
contextBridge.exposeInMainWorld('native', {
  cache: () => call('cache'),
  settings: () => call('settings'),
  saveSettings: s => call('save-settings', s),
  pull: () => call('pull'),
  importBackup: () => call('import'),
  pdf: (html, name, landscape) => call('pdf', { html, name, landscape }),
  print: (html, landscape) => call('print', { html, landscape }),
  open: url => call('external', url)
});
