(() => {
 let dialog,pending;
 window.requestConfirm=(title,message,onConfirm)=>{
  if(dialog?.open){dialog.focus();return;}
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='actionConfirmDialog';dialog.className='action-confirm-dialog';dialog.setAttribute('aria-labelledby','actionConfirmTitle');dialog.setAttribute('aria-describedby','actionConfirmMessage');
   dialog.innerHTML='<form method="dialog"><h2 id="actionConfirmTitle"></h2><p id="actionConfirmMessage"></p><div class="action-confirm-buttons"><button id="actionConfirmCancel" name="action" value="cancel" autofocus>Cancel</button><button id="actionConfirmAccept" name="action" value="confirm">Confirm</button></div></form>';
   document.body.appendChild(dialog);
   dialog.addEventListener('close',()=>{const callback=pending;pending=null;if(dialog.returnValue==='confirm'&&typeof callback==='function')Promise.resolve().then(callback).catch(error=>window.showToast?.(error.message||'Unable to finish the action.'));});
  }
  dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=message;dialog.returnValue='';pending=onConfirm;dialog.showModal();
 };
})();
