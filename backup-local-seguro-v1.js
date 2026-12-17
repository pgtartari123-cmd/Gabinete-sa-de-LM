/* Gabinete Lene Martins — backup local criptografado, v2.
   Não depende do Supabase e não exporta credenciais de acesso. */
(function(){
'use strict';
const KEY='gabineteDigitalDemo';
const EXTRA_KEYS=['gabineteAcompanhamentos','gabineteLembretesContatos'];
const FORMAT='gabinete-local-encrypted', VERSION=2, ITERATIONS=600000;
const MAX_FILE=24*1024*1024;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const aad=enc.encode('Gabinete LM|'+FORMAT+'|'+VERSION+'|PBKDF2-SHA256|'+ITERATIONS+'|AES256-GCM');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const allowedKey=k=>!['__proto__','constructor','prototype'].includes(k);
function requireCrypto(){
 if(!globalThis.crypto?.subtle||!globalThis.crypto?.getRandomValues)throw Error('A criptografia não está disponível neste navegador. Abra o aplicativo pelo endereço HTTPS.');
}
function arr(v,title){if(!Array.isArray(v)||v.some(x=>!object(x)))throw Error(title+' inválido. Nenhum dado foi alterado.');return v}
function validateData(d){
 if(!object(d))throw Error('Dados locais inválidos.');
 arr(d.people,'Cadastros');arr(d.agenda,'Agenda');
 return d;
}
function readDB(){
 const raw=localStorage.getItem(KEY);
 if(raw===null)return{people:[],agenda:[]};
 try{return validateData(JSON.parse(raw))}catch(e){throw Error('Não foi possível ler o banco local. Não limpe os dados deste aparelho.')}
}
function snapshot(){
 const data=readDB(),extras={};
 for(const name of EXTRA_KEYS){const raw=localStorage.getItem(name);if(raw!==null){try{extras[name]=arr(JSON.parse(raw),name)}catch(e){throw Error('Há dados locais inválidos em um módulo auxiliar. Nenhum arquivo incompleto foi gerado.')}}}
 return {type:'gabinete-local-backup',version:2,createdAt:new Date().toISOString(),data,extras};
}
function to64(bytes){let str='';for(let off=0;off<bytes.length;off+=8192)str+=String.fromCharCode(...bytes.subarray(off,off+8192));return btoa(str)}
function from64(str,max){
 if(typeof str!=='string'||str.length>max*1.4+8||!/^[A-Za-z0-9+/]*={0,2}$/.test(str))throw Error('Arquivo de backup inválido.');
 const raw=atob(str);if(raw.length>max)throw Error('Arquivo de backup muito grande.');
 return Uint8Array.from(raw,x=>x.charCodeAt(0))
}
async function derive(password,salt){
 requireCrypto();
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(payload,password){
 requireCrypto();
 if(typeof password!=='string'||password.length<16)throw Error('Use uma senha de pelo menos 16 caracteres.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(password,salt);
 const plaintext=enc.encode(JSON.stringify(payload));
 if(plaintext.length>MAX_FILE/2)throw Error('O banco local é muito grande para esta versão de backup.');
 const alg={name:'AES-GCM',iv,additionalData:aad,tagLength:128};
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt(alg,key,plaintext));
 // Verifica o arquivo antes de exportar; qualquer erro interrompe o download.
 const verification=new Uint8Array(await crypto.subtle.decrypt(alg,key,ciphertext));
 if(verification.length!==plaintext.length||verification.some((v,i)=>v!==plaintext[i]))throw Error('Falha na verificação do backup.');
 return{format:FORMAT,version:VERSION,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,cipher:'AES-256-GCM',salt:to64(salt),iv:to64(iv),ciphertext:to64(ciphertext)};
}
function validateSnapshot(payload){
 if(!object(payload)||payload.type!=='gabinete-local-backup'||![1,2].includes(payload.version))throw Error('O arquivo não é um backup reconhecido do Gabinete.');
 validateData(payload.data);
 if(payload.version===2){if(!object(payload.extras))throw Error('Dados auxiliares inválidos.');for(const k of Object.keys(payload.extras)){if(!EXTRA_KEYS.includes(k))throw Error('Módulo não reconhecido no backup.');arr(payload.extras[k],k)}}
 return payload;
}
async function openEnvelope(envelope,password){
 if(!object(envelope)||envelope.format!==FORMAT||envelope.version!==VERSION||envelope.kdf!=='PBKDF2-SHA256'||envelope.iterations!==ITERATIONS||envelope.cipher!=='AES-256-GCM')throw Error('Formato criptografado não reconhecido.');
 const salt=from64(envelope.salt,16),iv=from64(envelope.iv,12),ciphertext=from64(envelope.ciphertext,MAX_FILE);
 if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw Error('Arquivo de backup inválido.');
 const key=await derive(password,salt);
 let clear;try{clear=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,ciphertext)}catch(_){throw Error('Senha incorreta ou arquivo alterado. Nenhum dado foi importado.')}
 try{return validateSnapshot(JSON.parse(dec.decode(clear)))}catch(e){throw Error('Arquivo decifrado, mas os dados não têm o formato esperado.')}
}
const id=x=>x&&x.id!==undefined&&x.id!==null&&String(x.id).trim()?'id:'+String(x.id):null;
const cpf=x=>String(x?.cpf||'').replace(/\D/g,'');
const norm=s=>String(s??'').trim().toLowerCase();
function legacyPerson(x){const c=cpf(x);if(c.length===11)return'cpf:'+c;const n=norm(x.nome),b=String(x.nascimento||'').trim();return n&&b?'nome:'+n+'|'+b:null}
function legacyAgenda(x){return x.assunto&&x.data?'agenda:'+norm(x.assunto)+'|'+x.data+'|'+String(x.hora||''):null}
function recordKey(x){return id(x)}
function safeMerge(current,incoming,kind,stats,depth=0){
 const out=current.slice();
 for(const item of incoming){
  const k=id(item);
  let found=k?out.findIndex(x=>id(x)===k):-1;
  if(found<0){
   const fallback=kind==='people'?legacyPerson(item):kind==='agenda'?legacyAgenda(item):null;
   if(fallback){
    const matches=out.map((x,i)=>({x,i})).filter(v=>(kind==='people'?legacyPerson(v.x):legacyAgenda(v.x))===fallback);
    if(matches.length>1){stats.conflicts++;continue}
    if(matches.length===1){const m=matches[0];if(k&&id(m.x)&&id(m.x)!==k){stats.conflicts++;continue}found=m.i}
   }
  }
  if(found<0){
   if(out.some(x=>same(x,item)))continue;
   if(!k&&kind!=='people'&&kind!=='agenda'){stats.conflicts++;continue}
   if(!k&&(kind==='people'?!legacyPerson(item):kind==='agenda'?!legacyAgenda(item):false)){stats.conflicts++;continue}
   out.push(item);stats.added++;continue;
  }
  const existing=out[found];
  if(same(existing,item))continue;
  // Só acrescenta itens ausentes em listas conhecidas; nunca troca o cadastro ou a demanda atual.
  if(depth<5){
    const merged={...existing};
    const lists=['demandas','atendimentos','procedimentosRealizados','historico'];
    for(const list of lists){
     if(Array.isArray(item[list])&&item[list].every(object)){
      if(!own(existing,list)||existing[list]==null){merged[list]=item[list];stats.nested+=item[list].length;}
      else if(Array.isArray(existing[list])&&existing[list].every(object)){
       const sub={added:0,nested:0,conflicts:0};merged[list]=safeMerge(existing[list],item[list],list,sub,depth+1);stats.nested+=sub.added+sub.nested;stats.conflicts+=sub.conflicts;
      }
     }
    }
    out[found]=merged;
  }
  stats.conflicts++;
 }
 return out;
}
function buildRestore(current,payload){
 validateData(current);validateSnapshot(payload);
 const stats={added:0,nested:0,conflicts:0},old=payload.data;
 // Cópia integral ao restaurar um armazenamento realmente vazio.
 if(current.people.length===0&&current.agenda.length===0&&Object.keys(current).every(k=>k==='people'||k==='agenda')){
  return{data:old,stats:{added:old.people.length+old.agenda.length,nested:0,conflicts:0},peopleAdded:old.people.length,agendaAdded:old.agenda.length};
 }
 const data={...current};
 data.people=safeMerge(current.people,old.people,'people',stats);
 const peopleAdded=data.people.length-current.people.length;
 data.agenda=safeMerge(current.agenda,old.agenda,'agenda',stats);
 const agendaAdded=data.agenda.length-current.agenda.length;
 for(const k of Object.keys(old)){if(!allowedKey(k)||k==='people'||k==='agenda')continue;if(!own(current,k))data[k]=old[k];else if(!same(current[k],old[k]))stats.conflicts++}
 return{data,stats,peopleAdded,agendaAdded};
}
function counts(d){return{people:d.people.length,demands:d.people.reduce((n,p)=>n+(Array.isArray(p.demandas)&&p.demandas.length?p.demandas.length:p.demanda?1:0),0),agenda:d.agenda.length}}
function isAdmin(){try{const p=JSON.parse(localStorage.getItem('gabinetePerfilAtual')||'null');return ['admin','administrador'].includes(String(p?.perfil||p?.tipoPerfil||'').toLowerCase())}catch(_){return false}}
function requireAdmin(){if(!isAdmin())throw Error('O backup está disponível apenas no perfil administrador.')}
function download(text){
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='backup-gabinete-seguro-'+new Date().toISOString().replace(/[:.]/g,'-')+'.gabinete.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function init(){
 if(!isAdmin()){document.getElementById('gabBackupPanel')?.remove();return}
 if(document.getElementById('gabBackupPanel'))return;
 const painel=document.getElementById('painel');if(!painel)return;
 const box=document.createElement('section');box.id='gabBackupPanel';box.className='card';box.style.cssText='margin:16px 0;padding:16px;border:1px solid #f0b8d1;border-radius:14px;background:#fff8fb';
 box.innerHTML='<h3>🛟 Segurança dos dados</h3><p>Faça uma cópia criptografada do banco local, incluindo cadastros ainda não sincronizados. Não é necessário estar conectado à nuvem.</p><p id="gabBackupCounts" style="font-weight:600"></p><label>Senha do backup (mínimo 16 caracteres)<input id="gabBackupPassword" type="password" autocomplete="new-password" minlength="16" placeholder="Crie uma senha forte"></label><label>Confirme a senha<input id="gabBackupConfirm" type="password" autocomplete="new-password" placeholder="Repita a senha"></label><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button id="gabBackupExport" type="button">⬇️ Gerar backup criptografado</button><button id="gabBackupImportBtn" type="button" class="btn-secundario">⬆️ Restaurar backup</button></div><div id="gabBackupRestore" hidden style="margin-top:12px"><label>Arquivo de backup<input id="gabBackupFile" type="file" accept=".json,application/json"></label><label>Senha da cópia criptografada<input id="gabRestorePassword" type="password" autocomplete="off" placeholder="Deixe vazio somente para o backup antigo"></label><button id="gabRestoreGo" type="button">Conferir e restaurar</button></div><p id="gabBackupStatus" role="status" aria-live="polite" style="font-size:14px;margin:10px 0 0;color:#334155;white-space:pre-wrap"></p><p style="font-size:13px;color:#475569">Após baixar, copie o arquivo em Meus Arquivos para o pendrive USB-C. Guarde a senha separada do arquivo: ela não é armazenada e, sem ela, não há como recuperar o backup. A cópia contém apenas dados deste aparelho; documentos exclusivos da nuvem e sessões de acesso não fazem parte dela.</p>';
 const title=painel.querySelector('.titulo-aba');if(title)title.insertAdjacentElement('afterend',box);else painel.prepend(box);
 const $=id=>box.querySelector('#'+id),status=msg=>{$('gabBackupStatus').textContent=msg};
 const busy=state=>['gabBackupExport','gabBackupImportBtn','gabRestoreGo'].forEach(id=>$(id).disabled=state);
 function updateCounts(){try{const c=counts(readDB());$('gabBackupCounts').textContent=c.people+' cadastros • '+c.demands+' demandas • '+c.agenda+' compromissos (inclui lixeira)'}catch(e){$('gabBackupCounts').textContent=e.message}}
 updateCounts();window.addEventListener('gabinete:dados-atualizados',updateCounts);window.addEventListener('focus',updateCounts);
 $('gabBackupExport').onclick=async()=>{busy(true);try{
   requireAdmin();
   const password=$('gabBackupPassword').value,confirmation=$('gabBackupConfirm').value;
   if(password!==confirmation)throw Error('As duas senhas não são iguais.');
   if(password.length<16)throw Error('Use uma senha de pelo menos 16 caracteres.');
   status('Gerando e conferindo a cópia criptografada...');
   const payload=snapshot(),c=counts(payload.data),file=await seal(payload,password);
   requireAdmin();download(JSON.stringify(file));status('✅ Backup criptografado gerado: '+c.people+' cadastros e '+c.demands+' demandas. Confira o arquivo em Downloads e copie para o pendrive.');
   $('gabBackupPassword').value='';$('gabBackupConfirm').value='';
  }catch(e){status('⚠️ '+e.message)}finally{busy(false);updateCounts()}
 };
 $('gabBackupImportBtn').onclick=()=>{$('gabBackupRestore').hidden=!$('gabBackupRestore').hidden};
 $('gabRestoreGo').onclick=async()=>{busy(true);try{
   requireAdmin();const file=$('gabBackupFile').files?.[0];if(!file)throw Error('Escolha o arquivo de backup.');
   if(file.size>MAX_FILE)throw Error('Arquivo grande demais para esta versão.');
   const parsed=JSON.parse(await file.text());
   let payload;
   if(parsed.format===FORMAT)payload=await openEnvelope(parsed,$('gabRestorePassword').value);
   else{if(!confirm('Este é um backup antigo sem criptografia. Importe apenas se você criou este arquivo e confia na sua origem. Continuar?'))return;payload=validateSnapshot(parsed)}
   requireAdmin();const current=readDB(),plan=buildRestore(current,payload),c=counts(payload.data),s=plan.stats;
   const msg='Backup conferido: '+c.people+' cadastros, '+c.demands+' demandas e '+c.agenda+' compromissos.\n\nAdicionar '+plan.peopleAdded+' cadastros, '+plan.agendaAdded+' compromissos e '+s.nested+' itens de registros existentes.\nDivergências: '+s.conflicts+' (versões atuais mantidas).\n\nAs informações atuais não serão substituídas. Continuar?';
   if(!confirm(msg))return;
   requireAdmin();const newest=readDB();if(!same(current,newest))throw Error('Os dados locais mudaram durante a conferência. Gere um novo backup e confira a restauração outra vez.');
   // Preserva módulos existentes. Só repõe módulos auxiliares completamente ausentes.
   const extraToRestore=[];for(const name of EXTRA_KEYS)if(payload.extras&&own(payload.extras,name)&&localStorage.getItem(name)===null)extraToRestore.push([name,JSON.stringify(payload.extras[name])]);
   const writes=[[KEY,JSON.stringify(plan.data)],...extraToRestore],previous=writes.map(([name])=>[name,localStorage.getItem(name)]);
   try{for(const [name,value] of writes)localStorage.setItem(name,value)}catch(e){for(const [name,value] of previous){try{if(value===null)localStorage.removeItem(name);else localStorage.setItem(name,value)}catch(_){}}throw Error('Não foi possível gravar os dados, possivelmente por espaço insuficiente no aparelho. Não apague os backups.')}
   window.dispatchEvent(new Event('gabinete:dados-atualizados'));updateCounts();
   status('✅ Restauração local concluída. Cadastros existentes foram preservados. Confira na aba Pessoas antes de sincronizar.');$('gabRestorePassword').value='';$('gabBackupFile').value='';
  }catch(e){status('⚠️ Não foi possível restaurar: '+e.message)}finally{busy(false)}
 };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.addEventListener('focus',init);window.addEventListener('gabinete:dados-atualizados',init);setInterval(init,5000);
})();
