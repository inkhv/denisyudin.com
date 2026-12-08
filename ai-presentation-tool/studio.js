import { editBrief, describeBrief } from './briefing.js';
import { covers } from '../ai-stream-ppt/covers.js';
import { styles as rmStyles, sections, skills } from './catalog.js?v=creative-slides1';
import { creativeStyles } from './creative-styles.js';
import { mountWall } from './wall.js';
import * as bridge from './bridge.js?v=file-stream1';

const $ = id => document.getElementById(id);
const creativeById = new Map(creativeStyles.map(item => [item.id, item]));
const styles = [...creativeStyles, ...rmStyles];
const styleById = new Map(styles.map(item => [item.id,item]));
const templates = covers.map(item => ({ ...item, image: '../ai-stream-ppt/assets/cover-' + item.id + '.webp' }));
const catalog = new Map([...templates,...styles].map(item => [item.id,item]));
const models = Array.from($('model').options,o=>o.value);
const efforts = Array.from($('effort').options,o=>o.value);
const storageKey = 'ai-stream-presentation.brief.v1';
const newDraft = () => ({ briefing:null, template:null, choice:null, model:models[0], effort:efforts[1], text:'', messages:[], format:'pptx', source:'', target:'', extra:'' });
let storageOK = true;
function restore() {
  const clean = newDraft();
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (!data || typeof data !== 'object') return clean;
    if (describeBrief(data.briefing)) clean.briefing=data.briefing;
    if (styleById.has(data.choice)) clean.choice = data.choice;
    const template=data.template || data.choice;
    if (templates.some(t=>t.id===template)) clean.template=template;
    if (models.includes(data.model)) clean.model = data.model;
    if (efforts.includes(data.effort)) clean.effort = data.effort;
    if (['chat','html','pptx','figma'].includes(data.format)) clean.format=data.format;
    for (const k of ['source','target','extra']) if(typeof data[k]==='string') clean[k]=data[k].slice(0,1024);
    if (typeof data.text === 'string') clean.text = data.text.slice(0,16000);
    if (Array.isArray(data.messages)) clean.messages = data.messages.filter(m =>
      m && typeof m.text === 'string' && typeof m.reply === 'string');
  } catch { /* The studio also works without browser storage. */ }
  return clean;
}
const draft = restore();
let isPrivate = false, inputWasPrivate = false, inBrief = Boolean(draft.messages.length);
let viewMode = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'grid' : 'flow';
let inspecting = null, activeJob = null, busy = false, retry = null, pollTimer;
let pendingFiles = [];
const maxFiles = 6;
const allowedExtensions = $('attachments').accept.split(',');
function storeDraft() {
  if (!isPrivate) {
    try {
      const publicDraft = { ...draft, text: inputWasPrivate ? '' : draft.text, messages: draft.messages.filter(m=>!m.private) };
      sessionStorage.setItem(storageKey,JSON.stringify(publicDraft));
      storageOK = true;
    } catch { storageOK = false }
  }
  $('storage-note').textContent = isPrivate ? 'Личные заметки хранятся в памяти до перезагрузки' :
    !storageOK ? 'Черновик хранится в памяти до перезагрузки' :
    draft.messages.some(m=>m.private) || inputWasPrivate ? 'Приватный текст остаётся в памяти · новые сообщения сохраняются в этой вкладке' :
    bridge.connected() ? 'Черновик сохраняется в этой вкладке' : 'Для сборки нужен Mac с настроенным Codex.';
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
  const image = item.preview || item.image;
  if (image) {
    const img=el('img',cls); img.src=image; img.alt=''; img.draggable=false; return img;
  }
  const poster=el('span',cls+' poster');
  const lettering=el('span'); lettering.append('ИТОГИ',el('br'),'КВАРТАЛА'); poster.append(lettering); return poster;
}
const aiStreamFile = 'CSJO6EHIsKkp0TfBQavCxt/AI-STREAM-PP';
const rmFile = '2OA0xMOG0xCY0lNGWW7Vtd/RM-Layout-Lab';
function styleLibrary(item) { return creativeById.has(item.id) ? 'Creative slides' : 'RM Library' }
function figma(item, node=item.node, file=styleById.has(item.id) && !creativeById.has(item.id) ? rmFile : aiStreamFile) {
  return 'https://www.figma.com/design/'+file+'?node-id='+node.replace(':','-');
}
function sourceLinks(item) {
  if (creativeById.has(item.id)) {
    const links = [['Референс в Figma', figma(item)]];
    if (item.series) links.push(['Вся серия', figma(item, item.series)]);
    return links;
  }
  if (styleById.has(item.id)) {
    const links = [['Макеты в Figma', figma(item)]];
    if (item.previewNode) links.push(['Обложка в Creative slides', figma(item, item.previewNode, aiStreamFile)]);
    return links;
  }
  const refs = sections[item.node] || [];
  return [['Шаблон в Figma',figma(item)],['Исходная обложка',figma(item,item.cover)],...refs.map(([name,id])=>[name,figma(item,id)])];
}
function inspect(item) {
  inspecting=item;
  const isStyle=styleById.has(item.id);
  $('detail-art').replaceChildren(picture(item,'detail-picture'));
  $('detail-art').classList.toggle('full-slide', creativeById.has(item.id) || Boolean(item.preview));
  $('detail-type').textContent=isStyle ? styleLibrary(item)+' / '+item.id : item.type;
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
    const b=el('button','template'); b.dataset.id=item.id; b.setAttribute('aria-pressed',String(item.id===draft.template));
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
  const code=item.id[0]+item.id.slice(1).padStart(2,'0');
  b.classList.toggle('slide-cover', creativeById.has(item.id) || Boolean(item.preview));
  b.append(picture(item),el('span','shade'),el('span','style-id',code),label,el('span','card-glyph'));
  setCardState(b);
  b.addEventListener('click',()=>inspect(item)); return b;
}
$('grid').append(...styles.map(makeCard));
const resizeWall=mountWall($('wall'),styles,makeCard);
function renderMode() {
  $('library').hidden=inBrief;
  $('brief').hidden=!inBrief;
  $('wall').hidden=inBrief || viewMode!=='flow';
  $('grid').hidden=inBrief || viewMode!=='grid';
  $('library-mode').setAttribute('aria-pressed',String(!inBrief));
  $('flow-mode').setAttribute('aria-pressed',String(!inBrief&&viewMode==='flow'));
  $('grid-mode').setAttribute('aria-pressed',String(!inBrief&&viewMode==='grid'));
  $('brief-mode').setAttribute('aria-pressed',String(inBrief));
  if (!$('wall').hidden) resizeWall();
}
function gallery(mode) { viewMode=mode; inBrief=false; renderMode() }
function syncSelection() {
  const item=catalog.get(draft.choice);
  const template=catalog.get(draft.template);
  $('chosen-template').hidden=!template;
  $('template-detail').textContent=template?'Шаблон · '+template.title:'';
  const extra=$('extra-preset').value;
  $('chosen').hidden=!item && !extra;
  $('chosen-detail').title=extra?'Параметры пресета':'Посмотреть оформление';
  $('chosen-detail').textContent=item ? (styleById.has(item.id)?'Стиль · ':'Шаблон · ')+item.title : '';
  if(extra) $('chosen-detail').textContent='Пресет · '+$('extra-preset').selectedOptions[0].textContent;
  for(const button of document.querySelectorAll('.template,.card')) {
    if(button.classList.contains('card')) setCardState(button);
    else button.setAttribute('aria-pressed',String(button.dataset.id===draft.template));
  }
}
let imageRetry, preview;
function clearPreview() {
  if(preview?.url) URL.revokeObjectURL(preview.url);
  preview=null;
}
function showImage(message,img) {
  if(preview?.job !== message.job) {
    clearPreview();
    const next={job:message.job};
    preview=next;
    next.loading=bridge.fileBlob(message.job).then(blob=>{
      if(preview===next) next.url=URL.createObjectURL(new Blob([blob],{type:'image/png'}));
      return next.url;
    });
  }
  const current=preview;
  current.loading.then(url=>{if(url && img.isConnected) img.src=url}).catch(()=>{
    if(preview===current) clearPreview();
    img.hidden=true;
  });
}
function selectedImages() {
  return draft.messages.filter(m=>m.kind==='image' && m.file && m.job && m.attached && !m.private);
}
function toggleImage(m) {
  if(isPrivate || busy)return;
  if(!m.attached && selectedImages().length + pendingFiles.length >= maxFiles){
    notice('К заданию можно приложить до шести исходников.');return;
  }
  m.attached=!m.attached;refreshDraft();
  if(m.attached) $('prompt').focus();
}
function renderImage(m,reply,lastImage) {
  const img=el('img','image-preview');img.alt=m.text;
  const actions=el('div','image-actions');
  const download=el('button','result-file','Скачать PNG');
  download.onclick=()=>bridge.downloadFile(m.job,m.file).catch(e=>notice(e.message));
  const attach=el('button','result-file',m.attached?'Убрать из задания':'К презентации');
  attach.disabled=busy || isPrivate;attach.onclick=()=>toggleImage(m);
  actions.append(download,attach);
  if(inBrief && bridge.connected() && (preview?.job===m.job || !preview && lastImage===m)) {
    showImage(m,img);
  } else {
    img.hidden=true;
    const show=el('button','result-file','Посмотреть');
    show.onclick=()=>{img.hidden=false;showImage(m,img);show.remove()};
    actions.prepend(show);
  }
  reply.append(img,actions);
}
const formatActions = {
  pptx:'Собрать PowerPoint', html:'Собрать HTML', figma:'Собрать в Figma', chat:'Спросить Codex'
};
const exampleTask = 'Собери пять слайдов по «Сказке о рыбаке и рыбке» для третьего класса. Покажи, как менялись просьбы старухи. Заверши вопросом для обсуждения.';
function attachmentTask() {
  if (isPrivate || inputWasPrivate || !pendingFiles.length) return '';
  if (pendingFiles.some(f=>/^presento-masked-[a-f0-9]{24}\.md$/i.test(f.name))) {
    return 'Сверстай обезличенный материал по слайдам, сохрани метки для последующего возврата значений.';
  }
  if (draft.format === 'chat') return 'Кратко опиши содержимое приложенных файлов.';
  if (pendingFiles.some(file => /\.(pdf|md|txt)$/i.test(file.name))) {
    return 'Сверстай презентацию по приложенным материалам. Выдели основные мысли, сохрани факты и цифры. Используй заголовки и разделы исходников для структуры слайдов. Подбери число слайдов по содержанию.';
  }
  return '';
}
function updateComposer() {
  const local = isPrivate || inputWasPrivate;
  const fileTask = attachmentTask();
  const followUp = draft.messages.some(m => !m.private && m.kind!=='image' && (m.context || m.file));
  $('prompt-label').textContent = local ? 'Личная заметка' : followUp ? 'Что изменить или уточнить?' :
    draft.format === 'chat' ? 'Что обсудить с Codex?' : 'Какую презентацию собрать?';
  $('prompt').placeholder = local ? 'Запись останется в этой вкладке.' : followUp ? 'Например, сократи заголовок второго слайда.' :
    draft.format === 'chat' ? 'Например, предложи план выступления для команды.' : 'Опишите задачу или прикрепите PDF, MD или TXT для вёрстки слайдов.';
  $('send-label').textContent = local ? 'Добавить заметку' : busy ? (activeJob ? 'Codex работает…' : 'Отправляем…') : formatActions[draft.format];
  if (fileTask && draft.format !== 'chat') {
    $('prompt-label').textContent = 'Презентация по документу';
    $('prompt').placeholder = 'Можно сразу начать сборку. При желании укажите аудиторию, число слайдов или что выделить.';
  } else if (fileTask && !draft.text.trim() && !busy) {
    $('prompt').placeholder = 'Задайте вопрос или отправьте файлы, чтобы получить краткое описание.';
    const masked=pendingFiles.some(f=>/^presento-masked-[a-f0-9]{24}\.md$/i.test(f.name));
    $('send-label').textContent = masked ? 'Сверстать в чате' : 'Описать файлы';
    if(masked)$('prompt').placeholder='Первый макет собирается только из проверенного Markdown. Можно выбрать «Бриф и тип».';
  }
  $('send').disabled = busy || (!draft.text.trim() && !fileTask);
  $('attach-files').disabled = busy || local;
  $('attachments').disabled = busy || local;
  $('example').hidden = local || busy || Boolean(fileTask) || draft.messages.length > 0 || Boolean(draft.text);
}
function refreshDraft() {
  const d=draft;
  $('model').value=d.model; $('effort').value=d.effort; $('prompt').value=d.text;
  $('model-name').textContent=$('model').selectedOptions[0].textContent;
  $('format').value=d.format; $('format-name').textContent=$('format').selectedOptions[0].textContent;
  $('source-figma').value=d.source; $('target-figma').value=d.target; $('extra-preset').value=d.extra;
  $('connect').classList.toggle('online',bridge.connected()); $('connect').querySelector('span').textContent=bridge.connected()?'Codex подключён':'Подключить Codex';
  $('connect').disabled=isPrivate || busy;
  $('connect').setAttribute('aria-label',bridge.connected()?'Проверить подключение Codex':'Подключить личный Codex');
  for(const key of ['model','effort','format','options']) $(key).disabled=busy || isPrivate;
  $('edit-brief').disabled=busy || isPrivate;
  $('edit-brief').textContent=d.briefing ? 'Бриф · '+describeBrief(d.briefing).split('.')[0] : 'Бриф и тип';
  $('privacy').disabled=busy;
  $('open-image').disabled=busy || isPrivate;
  $('image-attachments').replaceChildren(...selectedImages().map(m=>{
    const button=el('button','selection');button.type='button';button.disabled=busy || isPrivate;
    button.title='Убрать иллюстрацию из задания';button.setAttribute('aria-label','Убрать иллюстрацию '+m.text);
    button.append(el('span',null,'Иллюстрация · '+m.text),icon('close'));button.onclick=()=>toggleImage(m);
    return button;
  }));
  renderPendingFiles();
  updateComposer();
  $('effort-name').textContent=d.effort;
  $('effort-short').textContent=d.effort===efforts[1]?'Средне':d.effort;
  $('privacy').setAttribute('aria-checked',String(isPrivate));
  $('privacy').title=isPrivate?'Сохранять новые сообщения в этой вкладке':'Удалить сохранённую копию брифа и работать в памяти';
  syncSelection();
  $('brief-count').textContent=d.messages.length;
  $('brief-count').hidden=!d.messages.length;
  const lastImage=d.messages.findLast(m=>m.kind==='image' && m.file && !m.private);
  $('messages').replaceChildren(...d.messages.flatMap(m=>{
    const reply=el('li','reply'), replyText=document.createTextNode(m.reply);
    reply.append(el('strong',null,m.kind==='image'?'Krea · '+m.imageModel:m.agent?'Codex':'Студия'),replyText);
    if(m.masked && !m.file && /^<!-- presento-masked:v1 [0-9a-f]{24} -->/.test(m.reply)){
      const copy=el('button','result-file','Скопировать макет для Figma');
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(m.reply);notice('Макет скопирован. Вставьте его в плагин в разделе «Вернуть данные».')}
        catch{const range=document.createRange();range.selectNodeContents(replyText);
          const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
          notice('Текст макета выделен. Скопируйте его сочетанием клавиш.')}
      };
      reply.append(copy);
    }
    if(m.kind==='image' && m.file && m.job && !m.private) renderImage(m,reply,lastImage);
    else if(m.file && m.job) {
      const button=el('button','result-file','Скачать '+m.file);button.onclick=()=>bridge.downloadFile(m.job,m.file).catch(e=>notice(e.message));
      reply.append(button);
    }
    if(m.link && /^https:\/\/(www\.)?figma\.com\//.test(m.link)) {
      const a=el('a','result-file','Открыть в Figma');a.href=m.link;a.target='_blank';a.rel='noopener noreferrer';reply.append(a);
    }
    const user = el('li','user',m.text);
    if (m.attachments?.length) {
      const list = el('ul','file-list');
      list.setAttribute('aria-label','Отправленные файлы');
      list.append(...m.attachments.map(file => fileChip(file)));
      user.append(list);
    }
    return [user,reply];
  }));
  $('download').hidden=!d.messages.length;
  $('chat-title').textContent=d.messages.length ? 'Чат и файлы' : isPrivate ? 'Здесь будут ваши заметки' : 'Здесь появится результат';
  $('brief-info').textContent=isPrivate ? 'Добавляйте заметки в поле внизу. Они останутся в памяти вкладки до перезагрузки. Перед закрытием можно скачать текст задания.' :
    !d.messages.length ? 'Опишите задачу в поле внизу и отправьте её в Codex. В этом разделе появятся ответы, а после сборки — ссылка на готовую презентацию.' :
    d.messages.some(m=>m.kind!=='image' && (m.file || m.link)) ? 'Готовая презентация доступна под ответом Codex. Чтобы внести правки, отправьте следующее сообщение в этой вкладке.' :
    'Здесь собраны ваши сообщения и ответы. Продолжить работу можно в поле внизу.';
  storeDraft();
}
function describeStyle(item) {
  return [
    'Оформление презентации — '+item.title+'. '+item.note,
    'Шрифт — '+item.type,
    'Палитра — '+item.palette.join(', ')+'.',
    'Композиции для обложки, иллюстрации, таблицы и колонок — '+item.layouts.join(' / ')+'.'
  ].join('\n');
}
function download() {
  const d=draft, item=d.extra?null:catalog.get(d.choice);
  const lines=['# Бриф презентации','','Модель — '+d.model,'Глубина погружения — '+d.effort,'Конфиденциальные данные — '+(isPrivate?'да':'нет'),''];
  if (d.briefing) lines.push(describeBrief(d.briefing),'');
  const template=catalog.get(d.template);
  if(template) lines.push('## Шаблон · '+template.title,'',...sourceLinks(template).map(([name,url])=>'- ['+name+']('+url+')'),'');
  if (d.extra) lines.push('Пресет — '+d.extra,'');
  if (item) {
    lines.push('## '+item.title,'',styleById.has(item.id)?styleLibrary(item)+' · '+item.id:'Готовый шаблон · '+item.type);
    if (creativeById.has(item.id)) lines.push(describeStyle(item));
    else if (item.note) lines.push(item.note,'Палитра — '+item.palette.join(', '),'Макеты обложки, ключевого визуала, таблицы и колонок — '+item.layouts.join(', '));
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
$('library-mode').onclick=()=>gallery(viewMode);
$('brief-mode').onclick=()=>{inBrief=true; renderMode();refreshDraft()};
$('detail').querySelector('.dialog-close').onclick=()=>$('detail').close();
$('detail').addEventListener('click',e=>{
  if(e.target!==$('detail')) return;
  const b=$('detail').getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) $('detail').close();
});
$('apply').onclick=()=>{
  if(styleById.has(inspecting.id)){draft.choice=inspecting.id;draft.extra='';$('extra-preset').value=''}
  else draft.template=inspecting.id;
  $('detail').close();syncSelection();storeDraft();
  $('prompt').focus({preventScroll:true});
};
$('template-detail').onclick=()=>inspect(catalog.get(draft.template));
$('clear-template').onclick=()=>{draft.template=null;syncSelection();storeDraft();$('prompt').focus()};
$('chosen-detail').onclick=()=>draft.extra ? $('settings').showModal() : inspect(catalog.get(draft.choice));
$('clear').onclick=()=>{draft.choice=null; draft.extra=''; $('extra-preset').value=''; syncSelection(); storeDraft(); $('prompt').focus()};
for(const key of ['model','effort','format']) $(key).onchange=()=>{draft[key]=$(key).value; refreshDraft(); if(key==='format' && draft.format==='figma' && !draft.target) $('settings').showModal()};
$('privacy').onclick=()=>{
  if(busy)return;
  isPrivate=!isPrivate;
  if (isPrivate) {
    clearPreview();imageRetry=null;$('image-prompt').value='';
    // Switching on protects even the text already entered before the switch.
    draft.messages.forEach(m=>{m.private=true});
    inputWasPrivate=Boolean(draft.text); retry=null;
    draft.source='';draft.target='';draft.briefing=null;pendingFiles=[];fileError('');notice('');
    draft.messages.forEach(m=>{delete m.job;delete m.file;delete m.link;delete m.pending});
    try { sessionStorage.removeItem(storageKey) } catch { /* Storage may be disabled. */ }
  }
  refreshDraft();
};
$('prompt').oninput=()=>{draft.text=$('prompt').value;
  inputWasPrivate=Boolean(draft.text) && (inputWasPrivate || isPrivate);
  updateComposer(); storeDraft()};
$('example').onclick=()=>{
  draft.text=draft.format==='chat' ? 'Предложи план из пяти слайдов по «Сказке о рыбаке и рыбке» для третьего класса.' : exampleTask;
  refreshDraft(); $('prompt').focus(); $('prompt').setSelectionRange(0,0); $('prompt').scrollTop=0;
};
$('prompt').onkeydown=e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches) {
    e.preventDefault(); if(!$('send').disabled) $('composer').requestSubmit();
  }
};
$('download').onclick=download;
const extraPresets=['scb-dark','b2b','b2b-light','cowork-simple','halva-b2b','rm-paper','rm-ink','rm-pitch','rm-ink-scb','y360'];
for(const name of extraPresets) $('extra-preset').add(new Option(name,'md:'+name));
$('extra-preset').add(new Option('Школа оратора','speaker-training'));
function fileError(text) {
  $('file-error').textContent = text;
  $('file-error').hidden = !text;
}
function fileChip(file, remove) {
  const chip = el('li','file-chip');
  const name = el('span','file-name',file.name);
  name.title = file.name;
  const size = file.size < 1024 ? file.size + ' Б' : file.size < 1024 ** 2
    ? Math.ceil(file.size / 1024) + ' КБ' : (file.size / 1024 ** 2).toLocaleString('ru', {maximumFractionDigits:1}) + ' МБ';
  chip.append(icon('clip'), name, el('span','file-size',size));
  if (remove) {
    const button = el('button');
    button.type = 'button';
    button.disabled = busy;
    button.setAttribute('aria-label','Убрать ' + file.name);
    button.append(icon('close'));
    button.onclick = remove;
    chip.append(button);
  }
  return chip;
}
function renderPendingFiles() {
  const list = $('pending-files');
  list.replaceChildren(...pendingFiles.map((file, index) => fileChip(file, () => {
    pendingFiles.splice(index, 1);
    retry = null;
    fileError('');
    renderPendingFiles();
    updateComposer();
    (list.children[index]?.querySelector('button') || $('attach-files')).focus();
  })));
  list.hidden = !pendingFiles.length;
}
function addFiles(files) {
  if (!files.length || $('attach-files').disabled) return;
  const next = [...pendingFiles];
  // Match the Mac service, which replaces an earlier source with the same normalized name.
  const serviceName = file => file.name.replace(/[^\p{L}\p{N}_. -]/gu, '_').normalize('NFC').toLowerCase();
  for (const file of files) {
    const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (!allowedExtensions.includes(extension)) {
      fileError('Формат «' + file.name + '» не поддерживается. Подойдут PDF, DOCX, PPTX, TXT, MD, CSV, PNG, JPG и WEBP.');
      return;
    }
    if ([...file.name].length > 120) {
      fileError('Сократите имя файла «' + file.name + '» до 120 символов вместе с расширением.');
      return;
    }
    if (next.some(other => serviceName(other) === serviceName(file))) {
      fileError('Файл «' + file.name + '» уже выбран. Для замены уберите предыдущий файл или переименуйте новый.');
      return;
    }
    next.push(file);
  }
  if (next.length + selectedImages().length > maxFiles) {
    fileError('Можно приложить до 6 файлов, включая выбранные иллюстрации.');
    return;
  }
  pendingFiles = next;
  retry = null;
  fileError('');
  renderPendingFiles();
  updateComposer();
}
function notice(text){$('run-notice').textContent=text;$('run-notice').hidden=!text}
function controls(items=[]) {
  $('output-actions').replaceChildren(...items);$('output-actions').hidden=!items.length;
}
function stopButton(imageJob) {
  const b=el('button',null,imageJob?'Прекратить ожидание':'Остановить');b.type='button';
  b.onclick=async()=>{try{await bridge.cancel(activeJob);b.disabled=true;notice(imageJob?'Прекращаю ожидание Krea…':'Останавливаю сборку…')}catch(e){notice(e.message)}};
  return b;
}
function finishJob(m,result) {
  m.reply=result.message||'Запрос завершён.'; m.file=result.file||'';m.link=result.figma_url||'';
  m.context=m.kind!=='image' && ['done','question'].includes(result.state);
  if(m.kind==='image' && m.file) clearPreview();
  m.pending=false; activeJob=null;busy=false;controls();notice('');refreshDraft();
  if(inBrief) $('brief').scrollTop=$('brief').scrollHeight;
}
async function watch(m) {
  clearTimeout(pollTimer);
  activeJob=m.job;busy=true;controls([stopButton(m.kind==='image')]);
  try {
    const result=await bridge.status(m.job);
    if(['done','question','error','cancelled'].includes(result.state))return finishJob(m,result);
    notice(result.progress||'Codex работает…');
  } catch(e) {
    if([401,404,410].includes(e.status))return finishJob(m,{message:e.message});
    if(!bridge.connected()){
      const reconnect=el('button',null,'Подключить Codex');reconnect.type='button';
      reconnect.onclick=async()=>{try{await bridge.connect();await watch(m)}catch(err){notice(err.message)}};
      controls([reconnect]);notice(e.message);return;
    }
    notice(e.message+' Повторяю подключение.');
  }
  pollTimer=setTimeout(()=>watch(m),2200);
}
for (const button of document.querySelectorAll('[data-upcoming]')) {
  button.onclick = () => {
    $('provider-title').textContent = button.dataset.upcoming;
    $('provider-info').showModal();
  };
}
$('connect').onclick=async()=>{
  if(bridge.connected()){
    try{await bridge.check();notice('Codex подключён к этой вкладке.')}catch(e){notice(e.message);refreshDraft()}
    return;
  }
  try{notice('Подтвердите доступ в окне Codex. Если браузер ограничивает локальную сеть, там же можно открыть студию на Mac.');await bridge.connect();notice('Codex подключён.');refreshDraft()}catch(e){notice(e.message)}
};
$('open-image').onclick=()=>{
  if(isPrivate || busy)return;
  $('image-status').hidden=true;$('image-dialog').showModal();$('image-prompt').focus();
};
$('close-image').onclick=()=>$('image-dialog').close();
$('image-form').onsubmit=async e=>{
  e.preventDefault();
  if(isPrivate || busy)return;
  const prompt=$('image-prompt').value.trim(), image_model=$('image-model').value, ratio=$('image-ratio').value;
  const imageModel=$('image-model').selectedOptions[0].textContent;
  if(prompt.length<3){$('image-status').hidden=false;$('image-status').textContent='Добавьте хотя бы три знака в описание.';return}
  const fingerprint=JSON.stringify([prompt,image_model,ratio]);
  if(imageRetry?.fingerprint!==fingerprint) imageRetry={fingerprint,id:crypto.randomUUID()};
  busy=true;
  for(const id of ['generate-image','close-image','image-model','image-ratio','image-prompt']) $(id).disabled=true;
  $('image-dialog').oncancel=e=>e.preventDefault();
  const status=$('image-status');status.hidden=false;
  try {
    status.textContent='Подключаем студию. При запросе подтвердите доступ в окне Codex.';
    if(!bridge.connected())await bridge.connect();
    if(!(await bridge.check()).image_generation)throw Error('Обновите локальную службу студии на Mac, чтобы создавать иллюстрации.');
    status.textContent='Передаём описание в Krea…';
    const {id}=await bridge.submit({request_id:imageRetry.id,private:false,format:'image',image_model,ratio,prompt});
    const m={kind:'image',imageModel,text:prompt,reply:'Krea создаёт иллюстрацию…',job:id,pending:true};
    draft.messages.push(m);imageRetry=null;$('image-prompt').value='';$('image-dialog').close();
    inBrief=true;renderMode();refreshDraft();await watch(m);
  }catch(err){
    busy=false;status.textContent=err.status===409?'Mac занят другой задачей. Отправьте описание после её завершения.':err.message;
    refreshDraft();
  }finally{
    for(const id of ['generate-image','close-image','image-model','image-ratio','image-prompt']) $(id).disabled=false;
    $('image-dialog').oncancel=null;
  }
};
$('edit-brief').onclick=()=>editBrief(draft.briefing, b=>{draft.briefing=b;refreshDraft()});
$('options').onclick=()=>$('settings').showModal();
$('attach-files').onclick = () => $('attachments').click();
$('attachments').onchange = e => {
  addFiles(Array.from(e.target.files));
  e.target.value = '';
};
const composer = $('composer');
composer.ondragover = e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  const allowed = !$('attach-files').disabled;
  e.dataTransfer.dropEffect = allowed ? 'copy' : 'none';
  composer.classList.toggle('file-over', allowed);
};
composer.ondragleave = e => {
  if (!composer.contains(e.relatedTarget)) composer.classList.remove('file-over');
};
composer.ondrop = e => {
  composer.classList.remove('file-over');
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  addFiles(Array.from(e.dataTransfer.files));
};
$('save-settings').onclick=()=>{
  const inputs=[$('source-figma'),$('target-figma')];
  for(const i of inputs){
    if(i.value && !/^https:\/\/(www\.)?figma\.com\/(design|file|slides)\/[A-Za-z0-9]+(?:[/?#]|$)/.test(i.value.trim())){
      i.setCustomValidity('Введите ссылку на файл Figma.');i.reportValidity();i.setCustomValidity('');return;
    }
  }
  draft.source=inputs[0].value.trim();draft.target=inputs[1].value.trim();draft.extra=$('extra-preset').value;
  if(draft.extra)draft.choice=null;
  $('settings').close();refreshDraft();
};
$('composer').onsubmit=async e=>{
  e.preventDefault(); if(busy) return;
  const typed = draft.text.trim();
  const message = typed || attachmentTask();
  if (!message) return;
  if(isPrivate||inputWasPrivate){
    draft.messages.push({text:message,reply:'Запись сохранена только в памяти вкладки.',private:true});draft.text='';
    inputWasPrivate=false;inBrief=true;renderMode();refreshDraft();$('brief').scrollTop=$('brief').scrollHeight;return;
  }
  const files=[...pendingFiles];
  const images=selectedImages().map(m=>m.job);
  const newMaskedFile=files.some(f=>/^presento-masked-[a-f0-9]+[.]md$/i.test(f.name));
  const recent=draft.messages.filter(m=>!m.private && m.kind!=='image');
  const maskedFollowUp=!files.length && recent.at(-1)?.masked;
  const masked=newMaskedFile || maskedFollowUp;
  if(newMaskedFile && typed) {notice('Для первого запуска по обезличенному файлу очистите поле сообщения. Тип и подачу можно задать в «Бриф и тип».');return}
  if(masked && (files.length>1 || images.length || draft.format==='figma')) {
    notice('Отправьте обезличенный Markdown отдельно. Выберите Чат, PowerPoint или HTML. Готовый текст можно перенести в Figma через плагин.');return;
  }
  if(draft.format==='figma'&&!draft.target){$('settings').showModal();$('target-figma').focus();return}
  fileError('');
  busy=true;refreshDraft();
  const fingerprint=JSON.stringify([message,draft.format,draft.model,draft.effort,draft.template,draft.choice,draft.extra,draft.target,draft.source,draft.messages.length,draft.briefing,images,files.map(f=>[f.name,f.lastModified,f.size])]);
  if(retry?.fingerprint!==fingerprint) retry={fingerprint,id:crypto.randomUUID()};
  try{
    for(const file of files) {
      const prefix=await file.slice(0,256).text();
      if(/^\s*\{\s*"format"\s*:\s*"(?:presento-local-key-v1|anon-key(?:-enc)?)"/.test(prefix))
        throw Error('Это локальный ключ восстановления. Уберите его и приложите Markdown для модели.');
      if(prefix.startsWith('<!-- presento-masked:') &&
         !/^presento-masked-[a-f0-9]{24}[.]md$/i.test(file.name))
        throw Error('Сохраните исходное имя обезличенного Markdown из плагина и приложите его заново.');
    }
    if(!bridge.connected()){notice('Подтвердите подключение в окне Codex.');await bridge.connect()}
    if(masked && !(await bridge.check()).masked_layout)
      throw Error('Для вёрстки с обратимыми метками обновите локальную службу Presento на Mac. Файл остался в поле.');
    refreshDraft();notice(files.length ? 'Передаю файлы на Mac…' : 'Передаю запрос в Codex…');
    // A standalone document starts a fresh deck. Written follow-ups keep the previous materials.
    const newDeckFromFiles = newMaskedFile || (files.length && recent.at(-1)?.masked) || (!typed && draft.format !== 'chat');
    const eligible = newDeckFromFiles ? [] : maskedFollowUp ? recent.slice(recent.findLastIndex(m=>m.maskedStart)) : recent;
    const history=eligible.flatMap(m=>m.agent&&m.reply?[{role:'user',text:m.text},{role:'assistant',text:m.reply}]:[{role:'user',text:m.text}]);
    const guidance=describeBrief(draft.briefing);
    const maskRules=masked ? 'Вложение обезличено. Сохрани каждую метку ⟦P…⟧ целиком, включая её маску и ID. Используй все метки. Распределяй их по текстовым блокам, которые можно редактировать. Для чата верни свёрстанный текст с заголовками Markdown.' : '';
    // Creative slides travel with the brief so that Macs with an earlier RM catalog can render them too.
    const creative = !draft.extra && creativeById.get(draft.choice);
    const materials = [...files];
    let design = creative ? describeStyle(creative) : '';
    if (creative && !masked && draft.format !== 'chat' && files.length + images.length < maxFiles) {
      const response = await fetch(creative.image);
      if (!response.ok) throw Error('Не удалось загрузить обложку выбранного стиля. Повторите отправку.');
      const name = 'style-reference-'+creative.id+'.webp';
      materials.push(new File([await response.blob()], name, {type:'image/webp'}));
      design += '\nВ '+name+' показан образец оформления. Используй его композицию, цвета и типографику. Текст и цифры презентации бери из брифа и пользовательских материалов.';
    }
    history.push({role:'user',text:[message,guidance,design,maskRules].filter(Boolean).join('\n\n')});
    const previous=eligible.filter(m=>(m.context||m.file)&&m.job).at(-1)?.job;
    const {id}=await bridge.submit({request_id:retry.id,private:false,format:draft.format,model:draft.model,
      effort:['low','medium','high'][efforts.indexOf(draft.effort)],choice:draft.extra||(creative ? draft.template : draft.choice)||draft.template,template:draft.template,
      source:masked?'':draft.source,target:masked?'':draft.target,masked_source:!!masked,history,previous,images},materials);
    const m={text:message,reply:'Codex работает…',job:id,pending:true,agent:true,masked:!!masked,maskedStart:newMaskedFile,attachments:files.map(({name,size})=>({name,size}))};
    draft.messages.push(m);if(draft.text.trim()===message)draft.text='';
    selectedImages().forEach(m=>{m.attached=false});
    retry=null;pendingFiles=[];
    inBrief=true;renderMode();refreshDraft();await watch(m);
  }catch(err){
    busy=false;refreshDraft();notice(err.status===409 ? 'На этом Mac уже идёт сборка. Задание осталось в поле. Отправьте его ещё раз, когда сборка закончится.' : err.message);
    if(err.status===410){for(const m of draft.messages){delete m.job;delete m.file}storeDraft()}
  }
};
sidebar(false);renderTemplates();renderMode();refreshDraft();
const pending=draft.messages.find(m=>m.pending&&m.job);
if(pending){inBrief=true;renderMode();watch(pending);refreshDraft()}
