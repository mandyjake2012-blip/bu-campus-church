(()=>{
 let promptEvent=null;
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;document.dispatchEvent(new Event('church-install-ready'));});
 window.addEventListener('appinstalled',()=>{promptEvent=null;document.dispatchEvent(new Event('church-install-ready'));});
 window.ChurchInstall={installed,available:()=>!!promptEvent,async prompt(){if(!promptEvent)return false;const p=promptEvent;promptEvent=null;await p.prompt();await p.userChoice;return true;}};
})();
