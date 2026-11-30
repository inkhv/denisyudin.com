import { covers } from '../ai-stream-ppt/covers.js';
import { styles, sections, skills } from './catalog.js';
import { mountWall } from './wall.js';

const $ = id => document.getElementById(id);
const styleById = new Map(styles.map(item => [item.id,item]));
const templates = covers.map(item => ({ ...item, image: '../ai-stream-ppt/assets/cover-' + item.id + '.webp' }));
const catalog = new Map([...templates,...styles].map(item => [item.id,item]));
const galleryOrder = [7,6,2,5,11,3,13,4,10,14,9,1,8,12].map(i => styleById.get('S'+i));
const models = Array.from($('model').options,o=>o.value);
const efforts = Array.from($('effort').options,o=>o.value);
const storageKey = 'ai-stream-presentation.brief.v1';
const newDraft = () => ({ choice:null, model:models[0], effort:efforts[1], text:'', messages:[] });
let storageOK = true;
function restore() {
  const clean = newDraft();
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (!data || typeof data !== 'object') return clean;
    if (catalog.has(data.choice)) clean.choice = data.choice;
    if (models.includes(data.model)) clean.model = data.model;
    if (efforts.includes(data.effort)) clean.effort = data.effort;
    if (typeof data.text === 'string') clean.text = data.text.slice(0,16000);
    if (Array.isArray(data.messages)) clean.messages = data.messages.filter(m =>
      m && typeof m.text === 'string' && typeof m.reply === 'string');
  } catch { /* The studio also works without browser storage. */ }
  return clean;
}
const draft = restore();
let isPrivate = false, inputWasPrivate = false, inBrief = false;
let viewMode = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'grid' : 'flow';
let inspecting = null;
function storeDraft() {
  if (!isPrivate) {
    try {
      const publicDraft = { ...draft, text: inputWasPrivate ? '' : draft.text, messages: draft.messages.filter(m=>!m.private) };
      sessionStorage.setItem(storageKey,JSON.stringify(publicDraft));
      storageOK = true;
    } catch { storageOK = false }
  }
  $('storage-note').textContent = isPrivate ? 'Конфиденциальный бриф · только в памяти до перезагрузки' :
    !storageOK ? 'Локальный бриф · только в памяти до перезагрузки' :
    draft.messages.some(m=>m.private) || inputWasPrivate ? 'Приватный текст остаётся в памяти · новые сообщения сохраняются в этой вкладке' :
    'Локальный бриф · сохраняется в этой вкладке';
}
function el(tag,cls,content) {
  const node=document.createElement(tag);
  if(cls) node.className=cls;
  if(content !== undefined) node.textContent=content;
  return node;
}
function icon(name) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
  use.setAttribute('href','#i-'+name); svg.setAttribute('aria-hidden','true'); svg.append(use); return svg;
}
function picture(item,cls='art') {
  if (item.image) {
    const img=el('img',cls); img.src=item.image; img.alt=''; img.draggable=false; return img;
  }
  const poster=el('span',cls+' poster');
  const lettering=el('span'); lettering.append('ИТОГИ',el('br'),'КВАРТАЛА'); poster.append(lettering); return poster;
}
function figma(item,node=item.node) {
  const file=styleById.has(item.id) ? '2OA0xMOG0xCY0lNGWW7Vtd/RM-Layout-Lab' : 'CSJO6EHIsKkp0TfBQavCxt/AI-STREAM-PP';
  return 'https://www.figma.com/design/'+file+'?node-id='+node.replace(':','-');
}
function sourceLinks(item) {
  if (styleById.has(item.id)) return [['Макеты в Figma',figma(item)]];
  const refs = sections[item.node] || [];
  return [['Шаблон в Figma',figma(item)],['Исходная обложка',figma(item,item.cover)],...refs.map(([name,id])=>[name,figma(item,id)])];
}
function inspect(item) {
  inspecting=item;
  const isStyle=styleById.has(item.id);
  $('detail-art').replaceChildren(picture(item,'detail-picture'));
  $('detail-type').textContent=isStyle ? 'RM Library / '+item.id : item.type;
  $('detail-title').textContent=item.title;
  $('detail-note').textContent=isStyle ? item.note : skills[item.id] ? 'Пресет AI Stream · '+skills[item.id] : 'Мастер-макеты и исходная обложка из AI Stream.';
  $('refs').replaceChildren(...sourceLinks(item).map(([name,url])=>{
    const a=el('a',null,name); a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; a.append(icon('ext')); return a;
  }));
  $('apply').textContent=isStyle ? 'Выбрать стиль' : 'Выбрать шаблон';
  $('detail').showModal();
}
const mobile = matchMedia('(max-width: 700px)');
function sidebar(open,focusButton=false) {
  const show=open && mobile.matches;
  document.body.classList.toggle('templates-open',show);
  $('sidebar').inert=mobile.matches && !show;
  $('veil').hidden=!show;
  $('show-templates').setAttribute('aria-expanded',String(show));
  document.querySelector('main').inert=show;
  if (show) $('hide-templates').focus();
  else if(focusButton && mobile.matches) $('show-templates').focus();
}
function renderTemplates() {
  const query=$('search').value.trim().toLocaleLowerCase('ru');
  const items=templates.filter(t=>(t.title+' '+t.type).toLocaleLowerCase('ru').includes(query));
  $('template-count').textContent=items.length;
  $('templates').replaceChildren(...items.map(item=>{
    const b=el('button','template'); b.dataset.id=item.id; b.setAttribute('aria-pressed',String(item.id===draft.choice));
    b.append(picture(item,'thumb'),el('span',null,item.title));
    b.addEventListener('click',()=> {sidebar(false); inspect(item)}); return b;
  }));
  if (!items.length) $('templates').append(el('p','no-results','Шаблонов с таким названием нет.'));
}
function setCardState(card) {
  const on=draft.choice===card.dataset.id;
  card.setAttribute('aria-pressed',String(on));
  card.querySelector('.card-glyph').replaceChildren(icon(on?'check':'ext'));
}
function makeCard(item) {
  const b=el('button','card'); b.dataset.id=item.id; b.setAttribute('aria-label',item.title+' · '+item.id);
  const label=el('span','card-copy');
  label.append(el('small',null,item.category),el('strong',null,item.title));
  const code='S'+item.id.slice(1).padStart(2,'0');
  b.append(picture(item),el('span','shade'),el('span','style-id',code),label,el('span','card-glyph'));
  setCardState(b);
  b.addEventListener('click',()=>inspect(item)); return b;
}
$('grid').append(...styles.map(makeCard));
const resizeWall=mountWall($('wall'),galleryOrder,makeCard);
function renderMode() {
  $('library').hidden=inBrief;
  $('brief').hidden=!inBrief;
  $('wall').hidden=inBrief || viewMode!=='flow';
  $('grid').hidden=inBrief || viewMode!=='grid';
  $('page-title').textContent=inBrief?'Рабочий бриф':'Стили презентаций';
  $('flow-mode').setAttribute('aria-pressed',String(!inBrief&&viewMode==='flow'));
  $('grid-mode').setAttribute('aria-pressed',String(!inBrief&&viewMode==='grid'));
  $('brief-mode').setAttribute('aria-pressed',String(inBrief));
  if (!$('wall').hidden) resizeWall();
}
function gallery(mode) { viewMode=mode; inBrief=false; renderMode() }
function syncSelection() {
  const item=catalog.get(draft.choice);
  $('chosen').hidden=!item;
  $('chosen-detail').textContent=item ? (styleById.has(item.id)?'Стиль · ':'Шаблон · ')+item.title : '';
  for(const button of document.querySelectorAll('.template,.card')) {
    if(button.classList.contains('card')) setCardState(button);
    else button.setAttribute('aria-pressed',String(button.dataset.id===draft.choice));
  }
}
function refreshDraft() {
  const d=draft;
  $('model').value=d.model; $('effort').value=d.effort; $('prompt').value=d.text;
  $('model-name').textContent=d.model; $('effort-name').textContent=d.effort;
  $('effort-short').textContent=d.effort===efforts[1]?'Средне':d.effort;
  $('send').disabled=!d.text.trim();
  $('privacy').setAttribute('aria-checked',String(isPrivate));
  $('privacy').title=isPrivate?'Сохранять новые сообщения в этой вкладке':'Удалить сохранённую копию брифа и работать в памяти';
  syncSelection();
  $('brief-count').textContent=d.messages.length;
  $('brief-count').hidden=!d.messages.length;
  $('messages').replaceChildren(...d.messages.flatMap(m=>{
    const reply=el('li','reply'); reply.append(el('strong',null,'Студия'),document.createTextNode(m.reply));
    return [el('li','user',m.text),reply];
  }));
  $('download').disabled=!d.messages.length;
  $('brief-info').textContent=d.messages.length ? 'Можно уточнить задачу следующим сообщением или скачать бриф для '+d.model+'.' : 'Опишите задачу в поле внизу. Здесь соберутся ваши сообщения, выбранный дизайн и настройки для передачи модели.';
  $('chat-title').textContent=isPrivate?'Конфиденциальный бриф':'Бриф презентации';
  storeDraft();
}
function followUp(d) {
  const n=d.messages.length;
  if (!n) return 'Задача добавлена в бриф. Кто увидит презентацию и что аудитория должна сделать после просмотра?';
  if (n===1 && d.effort!=='Быстро') return 'Уточнение добавлено. Какие факты, цифры и примеры важно сохранить на слайдах?';
  if (n===2 && d.effort==='Глубоко') return 'Добавлено. Какие возражения может вызвать предложение и чем вы хотите его подкрепить?';
  if (!d.choice) return 'Добавлено. Можно выбрать готовый шаблон слева или стиль из RM Library.';
  return 'Уточнение добавлено в бриф.';
}
function download() {
  const d=draft, item=catalog.get(d.choice);
  const lines=['# Бриф презентации','','Модель — '+d.model,'Глубина погружения — '+d.effort,'Конфиденциальные данные — '+(isPrivate?'да':'нет'),''];
  if (item) {
    lines.push('## '+item.title,'',styleById.has(item.id)?'Кастомный стиль RM · '+item.id:'Готовый шаблон · '+item.type);
    if (item.note) lines.push(item.note,'Палитра — '+item.palette.join(', '),'Макеты обложки, ключевого визуала, таблицы и колонок — '+item.layouts.join(', '));
    if (skills[item.id]) lines.push('Пресет — '+skills[item.id]);
    lines.push('',...sourceLinks(item).map(([name,url])=>'- ['+name+']('+url+')'),'');
  }
  lines.push('## Задача и уточнения','');
  for(const [i,m] of d.messages.entries()) {
    if(i>0) lines.push('### Уточнение '+i,'');
    lines.push(m.text,'');
  }
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));
  const a=el('a'); a.href=url; a.download='ai-stream-brief.md'; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('search').addEventListener('input',renderTemplates);
$('show-templates').onclick=()=>sidebar(true);
$('hide-templates').onclick=$('veil').onclick=()=>sidebar(false,true);
mobile.addEventListener('change',()=>sidebar(false));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && document.body.classList.contains('templates-open')) sidebar(false,true);
});
$('flow-mode').onclick=()=>gallery('flow');
$('grid-mode').onclick=()=>gallery('grid');
$('brief-mode').onclick=()=>{inBrief=!inBrief; renderMode()};
$('detail').querySelector('.dialog-close').onclick=()=>$('detail').close();
$('detail').addEventListener('click',e=>{
  if(e.target!==$('detail')) return;
  const b=$('detail').getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) $('detail').close();
});
$('apply').onclick=()=>{
  draft.choice=inspecting.id; $('detail').close(); syncSelection(); storeDraft();
  $('prompt').focus({preventScroll:true});
};
$('chosen-detail').onclick=()=>inspect(catalog.get(draft.choice));
$('clear').onclick=()=>{draft.choice=null; syncSelection(); storeDraft(); $('prompt').focus()};
for(const key of ['model','effort']) $(key).onchange=()=>{draft[key]=$(key).value; refreshDraft()};
$('privacy').onclick=()=>{
  isPrivate=!isPrivate;
  if (isPrivate) {
    // Switching on protects even the text already entered before the switch.
    draft.messages.forEach(m=>{m.private=true});
    inputWasPrivate=Boolean(draft.text);
    try { sessionStorage.removeItem(storageKey) } catch { /* Storage may be disabled. */ }
  }
  refreshDraft();
};
$('prompt').oninput=()=>{draft.text=$('prompt').value;
  inputWasPrivate=Boolean(draft.text) && (inputWasPrivate || isPrivate);
  $('send').disabled=!draft.text.trim(); storeDraft()};
$('prompt').onkeydown=e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches) {
    e.preventDefault(); if(!$('send').disabled) $('composer').requestSubmit();
  }
};
$('composer').onsubmit=e=>{
  e.preventDefault();
  const d=draft, message=d.text.trim();
  if(!message) return;
  d.messages.push({text:message,reply:followUp(d),private:isPrivate || inputWasPrivate}); d.text=''; inputWasPrivate=false;
  inBrief=true; renderMode(); refreshDraft();
  $('brief').scrollTop=$('brief').scrollHeight;
};
$('download').onclick=download;
sidebar(false); renderTemplates(); renderMode(); refreshDraft();
