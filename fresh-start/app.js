
'use strict';
const KEY='splitit_fresh_v1';
let state;
let editingId=null;
let reminder=null;
let receiptData=null;
let receiptLoading=false;
let receiptVersion=0;
function demoData(){return {people:[{id:'demo-1',name:'Aisha'},{id:'demo-2',name:'Rohan'},{id:'demo-3',name:'Maya'}],expenses:[{id:'demo-expense-1',description:'Weekly groceries',amount:12000,payer:'demo-1',split:{'demo-1':4000,'demo-2':4000,'demo-3':4000}},{id:'demo-expense-2',description:'Cab to campus',amount:4500,payer:'demo-2',split:{'demo-1':1500,'demo-2':1500,'demo-3':1500}}],payments:[]};}
try { state=JSON.parse(localStorage.getItem(KEY)) || demoData(); } catch { state=demoData(); }
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'AED '+(n/100).toFixed(2);
function id(){if(globalThis.crypto&&typeof crypto.randomUUID==='function')return crypto.randomUUID();if(globalThis.crypto&&typeof crypto.getRandomValues==='function'){const bytes=new Uint32Array(4);crypto.getRandomValues(bytes);return Array.from(bytes,x=>x.toString(16).padStart(8,'0')).join('');}return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(error){alert('Could not save on this device. Storage may be full or unavailable; try a smaller receipt or remove it.');}closeReminder();render();}
function loadDemo(){if(confirm('Replace the current data in this app with sample data?')){editingId=null;clearReceipt();state=demoData();save();}}
function cents(s){s=String(s).trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;const [a,b='']=s.split('.');const n=Number(a)*100+Number((b+'00').slice(0,2));return Number.isSafeInteger(n)&&n>0&&n<=100000000?n:null;}
function addPerson(){const n=$('person').value.trim();if(!n)return alert('Enter a name.');state.people.push({id:id(),name:n});$('person').value='';save();}
function removePerson(i){const p=state.people[i];if(state.expenses.some(e=>e.payer===p.id||Object.hasOwn(e.split,p.id))||state.payments.some(x=>x.from===p.id||x.to===p.id))return alert('This person appears in an expense or payment.');state.people.splice(i,1);save();}
function renderShares(){const method=$('method').value;$('shares').innerHTML=state.people.map((p,i)=>`<div class="row"><label><input type="checkbox" class="member" data-i="${i}" checked> ${esc(p.name)}</label>${method==='equal'?'':`<input class="weight" data-i="${i}" inputmode="decimal" placeholder="${method==='exact'?'AED':method==='percent'?'Percent':'Shares'}">`}</div>`).join('');}
function allocate(total,weights){const sum=weights.reduce((a,b)=>a+b,0);const raw=weights.map(w=>total*w/sum);const out=raw.map(Math.floor);let left=total-out.reduce((a,b)=>a+b,0);const order=raw.map((v,i)=>({i,r:v-out[i]})).sort((a,b)=>b.r-a.r||a.i-b.i);for(let j=0;j<left;j++)out[order[j].i]++;return out;}
function updatePreview(){
 const box=$('split-preview'), amount=cents($('amount').value), method=$('method').value;
 const selected=[...document.querySelectorAll('.member:checked')].map(e=>Number(e.dataset.i));
 if(!amount||!selected.length){box.textContent='Enter a valid amount and select people to see their shares.';return;}
 let parts;
 if(method==='equal') parts=allocate(amount,selected.map(()=>1));
 else {
  const vals=selected.map(i=>document.querySelector(`.weight[data-i="${i}"]`).value.trim());
  if(vals.some(v=>!/^\d+(?:\.\d{1,2})?$/.test(v))){box.textContent='Enter a value for each selected person to see their shares.';return;}
  const nums=vals.map(Number);
  if(nums.some(n=>!Number.isFinite(n)||n>1000000)){box.textContent='Enter smaller values to see their shares.';return;}
  if(method==='exact'){
   parts=vals.map(v=>cents(v)??(Number(v)===0?0:null));
   if(parts.some(n=>n===null)||parts.reduce((a,b)=>a+b,0)!==amount){box.textContent='Exact amounts must add up to the expense total.';return;}
  }else if(method==='percent'){
   const units=nums.map(n=>Math.round(n*100));
   if(units.reduce((a,b)=>a+b,0)!==10000){box.textContent='Percentages must add up to 100%.';return;}
   parts=allocate(amount,units);
  }else{
   if(!Number.isFinite(nums.reduce((a,b)=>a+b,0))||nums.reduce((a,b)=>a+b,0)<=0){box.textContent='Enter valid shares greater than zero in total.';return;}
   parts=allocate(amount,nums);
  }
 }
 if(parts.some(n=>!Number.isSafeInteger(n))){box.textContent='Enter smaller values to see their shares.';return;}
 box.innerHTML='<strong>Each person pays</strong>'+selected.map((i,j)=>`<div class="row">${esc(state.people[i].name)}: <strong>${money(parts[j])}</strong></div>`).join('');
}
function addExpense(){if(receiptLoading){$('error').textContent='Please wait for the receipt to finish loading.';return;}const fail=s=>{$('error').textContent=s;};const amount=cents($('amount').value),desc=$('description').value.trim(),payer=$('payer').value,method=$('method').value;const selected=[...document.querySelectorAll('.member:checked')].map(e=>Number(e.dataset.i));if(!desc||!amount||!payer||!selected.length)return fail('Enter a description and valid amount, choose a payer, and select at least one person.');let parts;if(method==='equal')parts=allocate(amount,selected.map(()=>1));else {const vals=selected.map(i=>document.querySelector(`.weight[data-i="${i}"]`).value.trim());if(vals.some(v=>!/^\d+(?:\.\d{1,2})?$/.test(v)))return fail('Enter a non-negative number with at most two decimal places for each selected person.');const nums=vals.map(Number);if(nums.some(n=>!Number.isFinite(n)||n>1000000))return fail('Each split value must be no more than 1,000,000.');if(method==='exact'){parts=vals.map(v=>cents(v)??(Number(v)===0?0:null));if(parts.some(v=>v===null)||parts.reduce((a,b)=>a+b,0)!==amount)return fail('Exact amounts must add up to the expense total.');}else if(method==='percent'){const units=vals.map(v=>Math.round(Number(v)*100));if(units.reduce((a,b)=>a+b,0)!==10000)return fail('Percentages must add up to 100%.');parts=allocate(amount,units);}else{if(nums.reduce((a,b)=>a+b,0)<=0)return fail('Shares must add up to more than zero.');parts=allocate(amount,nums);}}if(parts.some(n=>!Number.isSafeInteger(n)||n<0)||parts.reduce((a,b)=>a+b,0)!==amount)return fail('Could not calculate a valid split. Check your values.');const split={};selected.forEach((i,j)=>split[state.people[i].id]=parts[j]);const expense={id:editingId||id(),description:desc,amount,payer,split,receipt:receiptData};const expenses=state.expenses.slice();if(editingId){const index=expenses.findIndex(e=>e.id===editingId);if(index<0)return fail('This expense no longer exists.');expenses[index]=expense;}else expenses.push(expense);const next={...state,expenses};try{localStorage.setItem(KEY,JSON.stringify(next));}catch(error){return fail('Could not save this expense. Device storage may be full; try a smaller receipt or remove it.');}state=next;editingId=null;$('description').value='';$('amount').value='';$('error').textContent='';clearReceipt();closeReminder();render();}
function balances(){const b=Object.fromEntries(state.people.map(p=>[p.id,0]));for(const e of state.expenses){b[e.payer]+=e.amount;for(const [k,v] of Object.entries(e.split))b[k]-=v;}for(const p of state.payments){b[p.from]+=p.amount;b[p.to]-=p.amount;}return b;}
function plan(b){const people=state.people.filter(p=>b[p.id]!==0);if(people.length>14)return null;const n=people.length,size=2**n,sums=new Float64Array(size),groups=new Int16Array(size),choice=new Int16Array(size);groups.fill(-1);groups[0]=0;for(let mask=1;mask<size;mask++){const bit=mask&-mask,i=31-Math.clz32(bit);sums[mask]=sums[mask^bit]+b[people[i].id];for(let j=0;j<n;j++)if(mask&(1<<j)){const prev=mask^(1<<j),score=groups[prev]+(sums[mask]===0?1:0);if(score>groups[mask]){groups[mask]=score;choice[mask]=j;}}}let mask=size-1,group=[],all=[];while(mask){const j=choice[mask];group.push(people[j]);mask^=1<<j;if(sums[mask]===0){all.push(group);group=[];}}const result=[];for(const g of all){const debt=g.filter(p=>b[p.id]<0).map(p=>({id:p.id,n:-b[p.id]})),credit=g.filter(p=>b[p.id]>0).map(p=>({id:p.id,n:b[p.id]}));let i=0,j=0;while(i<debt.length&&j<credit.length){const a=Math.min(debt[i].n,credit[j].n);result.push({from:debt[i].id,to:credit[j].id,amount:a});debt[i].n-=a;credit[j].n-=a;if(!debt[i].n)i++;if(!credit[j].n)j++;}}return result;}
function record(i){const p=plan(balances())[i];if(!p)return;const input=prompt('How much was paid in AED? Maximum: '+money(p.amount),(p.amount/100).toFixed(2));if(input===null)return;const amount=cents(input);if(!amount||amount>p.amount){alert('Enter an amount greater than zero and no more than '+money(p.amount)+', with at most two decimal places.');return;}state.payments.push({...p,amount});save();}
function undoPayment(i){if(confirm('Undo this recorded payment?')){state.payments.splice(i,1);save();}}
function openReminder(i){const payments=plan(balances());if(!payments||!payments[i])return;const p=payments[i];reminder={from:state.people.find(x=>x.id===p.from)?.name||'there',to:state.people.find(x=>x.id===p.to)?.name||'me',amount:money(p.amount)};$('reminder-tone').value='gentle';$('reminder-box').hidden=false;updateReminder();$('reminder-box').scrollIntoView({behavior:'smooth',block:'center'});}
function updateReminder(){if(!reminder)return;const {from,to,amount}=reminder;const messages={gentle:`Hi ${from}! Just a gentle reminder that you have ${amount} to settle with ${to}. Whenever you get a chance, thank you!`,casual:`Hey ${from}! Quick reminder about the ${amount} for ${to}. Thanks!`,direct:`Hi ${from}, please settle the ${amount} you owe ${to}. Thank you!`};$('reminder-text').value=messages[$('reminder-tone').value];$('copy-status').textContent='';}
function closeReminder(){reminder=null;$('reminder-box').hidden=true;}
function calendarEscape(value){return String(value).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');}
function foldCalendarLine(line){const chunks=[];let part='',bytes=0;for(const ch of line){const length=new TextEncoder().encode(ch).length;if(bytes+length>75){chunks.push(part);part=' ';bytes=1;}part+=ch;bytes+=length;}chunks.push(part);return chunks.join('\r\n');}
function downloadReminder(){
 if(!reminder)return;
 const input=$('reminder-time').value;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)){ $('copy-status').textContent='Choose a date and time for your reminder.';return; }
 const when=new Date(input);
 if(!Number.isFinite(when.getTime())||when.getTime()<=Date.now()){$('copy-status').textContent='Choose a date and time in the future.';return;}
 const start=input.replace(/[-:]/g,'')+'00';
 const endDate=new Date(when.getTime()+15*60000);
 const pad=n=>String(n).padStart(2,'0');
 const end=endDate.getFullYear()+pad(endDate.getMonth()+1)+pad(endDate.getDate())+'T'+pad(endDate.getHours())+pad(endDate.getMinutes())+pad(endDate.getSeconds());
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Evenly//Reminder//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+id()+'@evenly.local','DTSTAMP:'+stamp,'DTSTART:'+start,'DTEND:'+end,'SUMMARY:'+calendarEscape('Remind '+reminder.from+' about '+reminder.amount),'DESCRIPTION:'+calendarEscape($('reminder-text').value),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Evenly reminder','TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'];
 const file=new Blob([lines.map(foldCalendarLine).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'});
 const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download='evenly-reminder.ics';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 $('copy-status').textContent='Downloaded. Open the file and save it in your calendar to set the alert.';
}
async function copyReminder(){const field=$('reminder-text');try{await navigator.clipboard.writeText(field.value);$('copy-status').textContent='Copied! Paste it into your message.';}catch{field.focus();field.select();$('copy-status').textContent='Select the message and press Ctrl+C to copy.';}}
function deleteExpense(i){if(confirm('Delete this expense? Recorded payments will remain and balances will be recalculated.')){if(editingId===state.expenses[i].id)editingId=null;state.expenses.splice(i,1);save();}}
function editExpense(i){const e=state.expenses[i];clearReceipt();receiptData=isReceipt(e.receipt)?e.receipt:null;showReceipt();editingId=e.id;$('description').value=e.description;$('amount').value=(e.amount/100).toFixed(2);$('payer').value=e.payer;$('method').value='exact';renderShares();document.querySelectorAll('.member').forEach(box=>{const person=state.people[Number(box.dataset.i)];box.checked=Object.hasOwn(e.split,person.id);if(box.checked)document.querySelector(`.weight[data-i="${box.dataset.i}"]`).value=(e.split[person.id]/100).toFixed(2);});$('error').textContent='Editing expense. Change the fields and choose Save expense.';updatePreview();showPage('expense');$('description').focus();$('description').scrollIntoView({behavior:'smooth',block:'center'});}
function isReceipt(value){return typeof value==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value);}
function showReceipt(){const has=!!receiptData;$('receipt-preview').hidden=!has;if(has)$('receipt-image').src=receiptData;else $('receipt-image').removeAttribute('src');}
function clearReceipt(){receiptVersion++;receiptLoading=false;receiptData=null;$('receipt').value='';$('receipt-status').textContent='';showReceipt();}
function selectReceipt(){const file=$('receipt').files[0];if(!file){clearReceipt();return;}const version=++receiptVersion;receiptLoading=false;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>1024*1024){$('receipt').value='';$('receipt-status').textContent='Please choose a JPEG, PNG or WebP image no larger than 1 MB. The previous receipt is unchanged.';return;}receiptLoading=true;$('receipt-status').textContent='Loading receipt...';const reader=new FileReader();reader.onload=()=>{if(version!==receiptVersion)return;receiptLoading=false;if(!isReceipt(reader.result)){$('receipt-status').textContent='Could not read this image. Please try another.';return;}receiptData=reader.result;showReceipt();$('receipt-status').textContent='Receipt ready to save.';};reader.onerror=()=>{if(version!==receiptVersion)return;receiptLoading=false;$('receipt-status').textContent='Could not read this image. Please try another.';};reader.readAsDataURL(file);}
function viewReceipt(i){const e=state.expenses[i];if(!e||!isReceipt(e.receipt))return;const section=$('history-receipt');$('history-receipt-image').src=e.receipt;section.hidden=false;section.scrollIntoView({behavior:'smooth',block:'center'});}
function render(){const name=k=>state.people.find(p=>p.id===k)?.name||'Unknown';$('people').innerHTML=state.people.map((p,i)=>`<span>${esc(p.name)} <button onclick="removePerson(${i})">Remove</button></span> `).join('')||'No people yet.';$('payer').innerHTML=state.people.map(p=>`<option value="${esc(p.id)}">Paid by ${esc(p.name)}</option>`).join('');renderShares();updatePreview();const b=balances();const balanceGroup=(title,people)=>people.length?`<h3>${title}</h3>`+people.map(p=>`<div class="row">${esc(p.name)}: <strong>${money(Math.abs(b[p.id]))}</strong></div>`).join(''):'';$('balances').innerHTML=state.people.length?balanceGroup('Owed money',state.people.filter(p=>b[p.id]>0))+balanceGroup('Owe money',state.people.filter(p=>b[p.id]<0))+balanceGroup('Settled',state.people.filter(p=>b[p.id]===0)):'Add people to begin.';const ps=plan(b);$('summary-people').textContent=state.people.length;$('summary-expenses').textContent=money(state.expenses.reduce((sum,e)=>sum+e.amount,0));$('summary-payments').textContent=ps===null?'?':ps.length;$('summary-payment-note').textContent=ps===null?'supports up to 14 unsettled people':ps.length?'fewest suggested transfers':'all settled';$('settlements').innerHTML=ps===null?'Exact settlement supports up to 14 people.':ps.length?ps.map((p,i)=>`<div class="row">${esc(name(p.from))} pays ${esc(name(p.to))} ${money(p.amount)} <button onclick="record(${i})">Record payment</button><button onclick="openReminder(${i})">Remind</button></div>`).join(''):'Everyone is settled.';$('history').innerHTML=state.expenses.map((e,i)=>`<div class="row">${esc(e.description)} - ${money(e.amount)} paid by ${esc(name(e.payer))} ${isReceipt(e.receipt)?`<button type="button" onclick="viewReceipt(${i})">View receipt</button>`:''} <button onclick="editExpense(${i})">Edit</button><button onclick="deleteExpense(${i})">Delete</button><details class="expense-details"><summary>View split breakdown</summary><p>Paid by <strong>${esc(name(e.payer))}</strong> ? Total <strong>${money(e.amount)}</strong></p><p class="muted">Only the people listed below share this expense.</p>${Object.entries(e.split).map(([personId,amount])=>`<div class="split-line"><span>${esc(name(personId))}</span><strong>${money(amount)}</strong></div>`).join('')}</details></div>`).join('')||'No expenses yet.';$('payment-history').innerHTML=state.payments.map((p,i)=>`<div class="row">${esc(name(p.from))} paid ${esc(name(p.to))} ${money(p.amount)} <button onclick="undoPayment(${i})">Undo</button></div>`).join('')||'No payments recorded yet.';}
render();
$('receipt').addEventListener('change',selectReceipt);
$('remove-receipt').addEventListener('click',clearReceipt);
$('close-history-receipt').addEventListener('click',()=>{$('history-receipt').hidden=true;$('history-receipt-image').removeAttribute('src');});
$('amount').addEventListener('input',updatePreview);
$('shares').addEventListener('input',updatePreview);
$('shares').addEventListener('change',updatePreview);
$('method').addEventListener('change',updatePreview);
updatePreview();

// Tabs show a section without navigating away or reloading saved data.
function showPage(page){
 const sections={balances:'group-balances',expense:'add-expense',activity:'expense-history',people:'group-people'};
 Object.entries(sections).forEach(([key,element])=>{$(element).hidden=key!==page;});
 document.querySelector('.overview').hidden=page!=='balances';
 document.querySelectorAll('.dashboard-nav button').forEach(button=>{if(button.dataset.page===page)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
 if(page!=='balances')closeReminder();
}
document.querySelectorAll('.dashboard-nav button').forEach(button=>button.addEventListener('click',()=>showPage(button.dataset.page)));
showPage('balances');
