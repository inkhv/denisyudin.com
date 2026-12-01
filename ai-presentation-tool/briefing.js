const types = {
  report: ['Отчёт', 'Начни с выводов, сопоставь показатели и заверши следующим шагом.'],
  offer: ['Предложение', 'Покажи задачу аудитории, предложение, доказательства и условия решения.'],
  talk: ['Выступление', 'Построй рассказ для устного выступления с одним тезисом на слайд.'],
  lesson: ['Обучение', 'Объясни материал по шагам и добавь пример для закрепления.'],
  portfolio: ['Кейс', 'Покажи исходную задачу, ход работы и результат.']
};
const density = ['Один тезис', 'Тезис и пример', 'Данные и детали'];
const samples = {
  report:['Итоги пилота','24 команды','попробовали сервис за месяц','18 продолжили работу · 6 завершили тест'],
  offer:['Предложение','Две недели','на проверку идеи с одной командой','Первая неделя — настройка · вторая — замер результата'],
  talk:['Выступление','Начните с вопроса','Что слушатель вспомнит завтра?','Один пример для зала · один вопрос для обсуждения'],
  lesson:['Практика','Шаг 1','сформулируйте цель слайда','Запишите вывод · подберите одно подтверждение'],
  portfolio:['Кейс','От идеи к пилоту','Команда проверила новый сценарий','Интервью → прототип → запуск']
};
const accent = ['Сдержанно', 'Один акцент', 'Контрастно'];
const overflow = {split:'Разделить материал на несколько слайдов', shorten:'Сократить текст, сохранив факты', full:'Сохранить весь объём, детали вынести в приложение'};

export function describeBrief(b) {
  if (!b || !Object.hasOwn(types,b.type) || !Object.hasOwn(overflow,b.overflow) ||
      ![0,1,2].includes(b.density) || ![0,1,2].includes(b.accent)) return '';
  const [name, instruction]=types[b.type];
  return [name+'. '+instruction, 'Плотность — '+density[b.density]+'.', 'Визуальная подача — '+accent[b.accent]+'.', 'При переполнении — '+overflow[b.overflow].toLowerCase()+'.'].join(' ');
}
export function editBrief(current, save) {
  const form=document.querySelector('#brief-settings form'), dialog=form.parentElement;
  const {kind,space,tone,excess}=form.elements;
  function choices(select, values) {
    select.replaceChildren(...Object.entries(values).map(([v,label])=>new Option(label,v)));
  }
  choices(kind,Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[0]])));
  choices(excess,overflow);
  const b=current || {type:'report',density:1,accent:1,overflow:'split'};
  kind.value=b.type; space.value=b.density; tone.value=b.accent; excess.value=b.overflow;
  function preview() {
    const sample=form.querySelector('.brief-sample');
    [...sample.children].forEach((el,i)=>{el.textContent=samples[kind.value][i]});
    sample.dataset.density=space.value;sample.dataset.accent=tone.value;
    form.querySelector('#density-label').textContent=density[space.value];
    form.querySelector('#tone-label').textContent=accent[tone.value];
    space.setAttribute('aria-valuetext',density[space.value]);tone.setAttribute('aria-valuetext',accent[tone.value]);
  }
  form.oninput=preview;preview();
  form.onsubmit=e=>{e.preventDefault();save({type:kind.value,density:Number(space.value),accent:Number(tone.value),overflow:excess.value});dialog.close()};
  form.querySelector('[data-reset]').onclick=()=>{save(null);dialog.close()};
  form.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.showModal();
}
