const { contextBridge } = require('electron');
const arg = (name) => (process.argv.find((a) => a.startsWith(`--ballz-${name}=`)) || '').split('=')[1] || '';
contextBridge.exposeInMainWorld('ballzDesktop', {
  port: +arg('port') || 3000,
  lanIPs: arg('ips').split(',').filter(Boolean),
});
