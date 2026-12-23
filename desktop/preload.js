// The only bridge between the pages and the app: a few buttons' worth. The game pages themselves
// get no special powers at all (they run exactly like in any browser).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('partyNight', {
  host: () => ipcRenderer.invoke('host'),
  info: () => ipcRenderer.invoke('info'),
  checkApp: () => ipcRenderer.invoke('checkApp'),   // is there a newer version of this app?
  updateApp: () => ipcRenderer.invoke('updateApp'), // download it (signed) and restart
  cast: () => ipcRenderer.invoke('cast'),          // opens the system's AirPlay / Cast settings
  castChrome: () => ipcRenderer.invoke('castChrome'), // opens this TV page in Google Chrome, to cast it
});
