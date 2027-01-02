"use strict";
const servicios = [
  {
    "key": "impresiones",
    "name": "Impresiones y copias",
    "icon": "printer",
    "group": "Impresión y acabados",
    "alt": "Lupa sobre pruebas de impresión en cian, magenta, amarillo y negro",
    "short": "Documentos a color o en blanco y negro.",
    "about": "Imprimimos desde una hoja suelta hasta el material de un curso completo. Elige color o blanco y negro, a una o dos caras.",
    "detail": "Indica el tamaño del papel, las páginas y el número de copias. Si tu archivo está listo, puedes adjuntarlo al abrir WhatsApp.",
    "tip": "Necesito 3 copias de un documento de 20 páginas a color, tamaño carta…"
  },
  {
    "key": "empastado",
    "name": "Empastado",
    "icon": "book-marked",
    "group": "Impresión y acabados",
    "alt": "Detalle de tres libros con cubiertas de tela y tapa dura",
    "short": "Tapa dura para libros, tesis y monográficos.",
    "about": "Protege tu tesis, libro o monográfico con una cubierta rígida. Revisamos contigo el texto de la portada y el acabado antes de preparar los ejemplares.",
    "detail": "Cuéntanos el número de páginas, la cantidad de ejemplares y las indicaciones de tu universidad para la portada.",
    "tip": "Quiero empastar 2 ejemplares de una tesis de 90 páginas…"
  },
  {
    "key": "encuadernacion",
    "name": "Encuadernación",
    "icon": "notebook",
    "group": "Impresión y acabados",
    "alt": "Vista de cerca de la espiral metálica de un cuaderno",
    "short": "Espirales para manuales, informes y apuntes.",
    "about": "Una encuadernación en espiral mantiene las páginas en orden y permite que tu manual quede abierto sobre la mesa mientras lo consultas.",
    "detail": "Indica el tamaño, la cantidad de hojas y los ejemplares. Dinos también si traes las hojas impresas o necesitas impresión.",
    "tip": "Tengo 50 hojas impresas tamaño carta y necesito encuadernarlas…"
  },
  {
    "key": "diagramacion",
    "name": "Diagramación",
    "icon": "panels-top-left",
    "group": "Impresión y acabados",
    "alt": "Publicación abierta con una composición tipográfica en amarillo y negro",
    "short": "Diseño de portadas, páginas y publicaciones.",
    "about": "Organizamos títulos, imágenes, tablas y espacios para que cada página de tu publicación se lea con facilidad, tanto en papel como en pantalla.",
    "detail": "Comparte la extensión, el formato de salida y cualquier referencia gráfica o guía de estilo que debamos seguir.",
    "tip": "Busco diagramar un manual de 24 páginas con fotos y gráficos…"
  },
  {
    "key": "asesoria",
    "name": "Asesoría de proyectos",
    "icon": "messages-square",
    "group": "Apoyo académico",
    "alt": "Asesor revisando un proyecto con estudiantes en la biblioteca",
    "short": "Orientación para tu investigación.",
    "about": "Trabajamos contigo en la pregunta de investigación, los objetivos y la metodología. Recibe orientación para definir qué hacer en tu siguiente entrega.",
    "detail": "Dinos el tema, el nivel académico, la etapa en que te encuentras y la duda que quieres resolver.",
    "tip": "Estoy preparando el anteproyecto y necesito revisar mis objetivos…"
  },
  {
    "key": "analisis",
    "name": "Análisis de datos",
    "icon": "chart-no-axes-combined",
    "group": "Apoyo académico",
    "alt": "Equipo revisando tablas y gráficos en una computadora",
    "short": "Organización e interpretación de resultados.",
    "about": "Te orientamos para ordenar datos, elegir gráficos y explicar los resultados de tu investigación en función de tus objetivos.",
    "detail": "Describe tu objetivo, el formato de los datos y el tipo de análisis que necesitas. Evita incluir datos personales en esta consulta.",
    "tip": "Tengo los resultados de una encuesta en Excel y necesito interpretarlos…"
  },
  {
    "key": "tesis",
    "name": "Formato de tesis",
    "icon": "file-text",
    "group": "Apoyo académico",
    "alt": "Estudiante tomando notas junto a su computadora",
    "short": "Presentación según las normas de tu institución.",
    "about": "Ajustamos los márgenes, el índice, la numeración, las tablas y las referencias de tu trabajo de grado de acuerdo con la guía de presentación de tu institución.",
    "detail": "Indica la extensión aproximada y si dispones de un modelo o una guía institucional.",
    "tip": "Mi tesis tiene 85 páginas y necesito ajustar el formato de las referencias…"
  },
  {
    "key": "revision",
    "name": "Revisión de originalidad",
    "icon": "file-check-2",
    "group": "Apoyo académico",
    "alt": "Persona revisando un documento impreso con un bolígrafo",
    "short": "Revisión de citas, fuentes y atribuciones.",
    "about": "Identificamos citas incompletas y pasajes que requieren atribución. Te acompañamos en la corrección del plagio y el uso responsable de tus fuentes.",
    "detail": "Dinos la extensión, la norma de citación que usas y qué secciones de tu texto te interesa revisar.",
    "tip": "Quisiera revisar las citas y las referencias de mi monográfico…"
  },
  {
    "key": "maestra",
    "name": "Registro escolar ELINE",
    "icon": "graduation-cap",
    "group": "Tecnología educativa",
    "alt": "Docente trabajando en el aula",
    "short": "Asistencia, calificaciones y boletines.",
    "about": "Organiza tu registro escolar digital por sección y período. Consulta las notas, gestiona la asistencia y prepara los boletines.",
    "detail": "Indica si eres docente o representas a un centro educativo y qué te gustaría consultar.",
    "tip": "Me interesa saber cómo funciona ELINE para mi centro educativo…"
  }
];
(() => {
  const $ = (query, root = document) => root.querySelector(query);
  const $$ = (query, root = document) => [...root.querySelectorAll(query)];
  const desktopNav = matchMedia('(min-width:961px)');
  const compact = matchMedia('(max-width:720px)');
  const header = $('#encabezado');
  const menu = $('#navegacion');
  const burger = $('.burger');
  const shade = $('.nav-shade');
  const subMenu = $('#lista-menu');
  const subToggle = $('.drop-toggle');
  const hero = $('#inicio');
  const whatsButton = $('.floating');
  const wrap = (n, length) => ((n % length) + length) % length;

  // Menús y ubicación de la sección activa.
  function servicesMenu(open) {
    subMenu.hidden = !open;
    subToggle.setAttribute('aria-expanded',String(open));
    subToggle.setAttribute('aria-label',open ? 'Ocultar lista de servicios' : 'Mostrar lista de servicios');
  }
  function mobileMenu(open) {
    if (!open) servicesMenu(false);
    menu.classList.toggle('open',open);
    shade.hidden = !open;
    burger.setAttribute('aria-expanded',String(open));
    burger.setAttribute('aria-label',open ? 'Cerrar menú' : 'Abrir menú');
    if (open) {
      menu.scrollTop = 0;
      $('.nav-link',menu).focus({preventScroll:true});
    }
  }
  burger.addEventListener('click',() => mobileMenu(shade.hidden));
  subToggle.addEventListener('click',() => servicesMenu(subMenu.hidden));
  desktopNav.addEventListener('change',() => mobileMenu(false));
  document.addEventListener('click',event => {
    const el = event.target;
    if (!el.closest('.menu-services')) servicesMenu(false);
    if (el.closest('a[href^="#"]') || !el.closest('#encabezado')) mobileMenu(false);
  });
  document.addEventListener('focusin',event => {
    if (!event.target.closest('#encabezado')) mobileMenu(false);
    if (!event.target.closest('.menu-services')) servicesMenu(false);
  });
  document.addEventListener('keydown',event => {
    if (event.key !== 'Escape' || $('dialog[open]')) return;
    if (!subMenu.hidden) {
      servicesMenu(false); subToggle.focus();
    } else if (!shade.hidden) {
      mobileMenu(false); burger.focus();
    }
  });
  const navLinks = $$('.nav-link').map(link => [link, $(link.hash)]);
  const contact = $('#contacto');
  let scheduled = false;
  function checkLocation() {
    const barEnd = header.offsetHeight;
    const mark = barEnd + Math.min(160,innerHeight * .25);
    const active = navLinks.filter(([,section]) => section.getBoundingClientRect().top <= mark)
      .sort((a,b)=> b[1].offsetTop - a[1].offsetTop)[0]?.[0] || navLinks[0][0];
    navLinks.forEach(([link]) => {
      link.classList.toggle('current',link === active);
      if (link === active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    header.classList.toggle('scrolled',scrollY > 12);
    whatsButton.hidden = hero.getBoundingClientRect().bottom > barEnd + 5 ||
      contact.getBoundingClientRect().top < innerHeight - 12;
    scheduled = false;
  }
  function updateLocation() {
    if(!scheduled) requestAnimationFrame(checkLocation);
    scheduled = true;
  }
  ['scroll','resize','load','pageshow'].forEach(type => window.addEventListener(type,updateLocation,{passive:true}));
  document.fonts.ready.then(updateLocation);
  updateLocation();

  // La portada cambia solo por una acción del visitante.
  const slides = $$('.slide',hero);
  const pagers = $$('[data-page]',hero);
  let index = 0;
  function showSlide(next) {
    index = wrap(next,slides.length);
    slides.forEach((slide,i) => {
      const selected = index === i;
      slide.classList.toggle('is-active',selected);
      slide.inert = !selected;
      if(selected) {
        slide.removeAttribute('aria-hidden');
        pagers[i].setAttribute('aria-current','true');
      } else {
        slide.setAttribute('aria-hidden','true');
        pagers[i].removeAttribute('aria-current');
      }
    });
  }
  pagers.forEach((button,i) => button.addEventListener('click',() => showSlide(i)));
  $$('[data-step]').forEach(button => button.addEventListener('click',() => showSlide(index + Number(button.dataset.step))));
  function arrows(root,move) {
    root.addEventListener('keydown',event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    });
  }
  function swipe(root,move) {
    let start;
    root.addEventListener('touchstart',e => {
      start=e.touches.length===1 ? e.touches[0] : null;
    },{passive:true});
    root.addEventListener('touchend',e => {
      if (!start || !e.changedTouches.length) return;
      const dx=e.changedTouches[0].clientX-start.clientX;
      const dy=e.changedTouches[0].clientY-start.clientY;
      if (Math.abs(dx)>55 && Math.abs(dx)>1.6*Math.abs(dy)) move(dx>0?-1:1);
      start=null;
    },{passive:true});
    root.addEventListener('touchcancel',() => { start=null; });
  }
  arrows($('.slider-controls'),step=>showSlide(index+step));
  swipe(hero,step=>showSlide(index+step));

  // Catálogo de nueve servicios.
  const showAll = $('.see-all');
  const filters = $('.filters');
  const cards = $$('.card', $('#catalogo'));
  let expanded = false;
  function updateCaption(){
    $('span',showAll).textContent = compact.matches ?
      (expanded ? 'Ver menos' : 'Ver todos') : (expanded ? 'Ver destacados' : 'Ver todos los servicios');
  }
  function refreshServices(category = 'Todos') {
    updateCaption();
    showAll.setAttribute('aria-expanded',String(expanded));
    filters.hidden = !expanded;
    $$('[data-filter]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.filter === category)));
    cards.forEach((card,i) => {
      card.hidden = expanded ? (category !== 'Todos' && card.dataset.category !== category) : i>2;
    });
    const count = cards.filter(card=>!card.hidden).length;
    $('#results-status').textContent = count === 1 ? '1 servicio' : count+' servicios';
    updateLocation();
  }
  showAll.addEventListener('click',() => {
    expanded = !expanded; refreshServices();
    if($('#servicios').getBoundingClientRect().top > innerHeight*.45) $('#servicios').scrollIntoView();
  });
  $('[data-all]').addEventListener('click',()=> {
    expanded = true; refreshServices(); mobileMenu(false);
    showAll.focus({preventScroll:true}); location.hash = 'servicios'; $('#servicios').scrollIntoView();
  });
  $$('[data-filter]').forEach(b=> b.addEventListener('click',()=>refreshServices(b.dataset.filter)));
  $$('a[href="#servicios"]').forEach(link=>link.addEventListener('click',()=>{
    if (link.closest('.slide-1')) {
      expanded=true;
      refreshServices('Impresión y acabados');
    } else refreshServices();
  }));
  compact.addEventListener('change',updateCaption);
  updateCaption();

  // Diálogos nativos. El acceso con contraseña pertenece al portal oficial.
  let returnTo = null;
  function showDialog(id,trigger = document.activeElement) {
    const old = $('dialog[open]');
    if (old) old.close();
    else returnTo = trigger.closest?.('.dropdown') ? (desktopNav.matches?subToggle:burger) : trigger;
    mobileMenu(false);
    const dialog = document.getElementById(id);
    dialog.showModal();
    dialog.scrollTop = 0;
    if(id==='panel') fitPanel(false);
  }
  $$('dialog').forEach(dialog => {
    dialog.addEventListener('click',event => {
      if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
    });
    dialog.addEventListener('close',() => {
      if (!$('dialog[open]') && returnTo) {
        returnTo.focus({preventScroll:true});
        returnTo = null;
      }
    });
  });
  $$('[data-dialog]').forEach(b=>b.addEventListener('click',()=>showDialog(b.dataset.dialog,b)));
  // El formulario de ELINE se carga cuando se abre la ventana, en este mismo origen.
  const acceso = $('#acceso-flotante');
  const panelAcceso = $('.login-panel',acceso);
  function abrirAcceso(trigger) {
    if (acceso.open) return;
    const frame = document.createElement('iframe');
    frame.title = 'Formulario de acceso docente de ELINE';
    frame.src = '/acceso-docente/panel';
    panelAcceso.replaceChildren(frame);
    showDialog('acceso-flotante',trigger);
  }
  $$('[data-abrir-acceso]').forEach(link=>link.addEventListener('click',event=>{
    if (event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    abrirAcceso(link);
  }));
  acceso.addEventListener('close',()=>panelAcceso.replaceChildren());
  window.addEventListener('message',event=>{
    if (!acceso.open || event.origin!==location.origin || event.source!==$('iframe',panelAcceso)?.contentWindow) return;
    if (event.data?.type==='adsp:cerrar-acceso') acceso.close();
    if (event.data?.type==='adsp:acceso-confirmado') location.assign('/dashboard');
  });
  if (new URLSearchParams(location.search).get('acceso')==='docente') abrirAcceso($('.access'));

  $('#detail-eline').addEventListener('click',()=>{ returnTo=null; $('#detalle').close(); });
  $$('[data-service]').forEach(b=> b.addEventListener('click',() => {
    const item = servicios.find(s=>s.key===b.dataset.service);
    const isEline = item.key === 'maestra';
    const cover = $('#detail-photo');
    cover.src = $('.card-'+item.key+' img').src;
    cover.alt = item.alt;
    $('#detail-group').textContent = item.group;
    $('#detail-title').textContent = item.name;
    $('#detail-about').textContent = item.about;
    $('#detail-description').textContent = item.detail;
    $('#quote-this').dataset.quote = item.key;
    $('#quote-this').hidden = isEline;
    $('#detail-eline').hidden = !isEline;
    $('#detail-info').hidden = isEline;
    showDialog('detalle',b);
  }));

  // La solicitud pasa a WhatsApp como un borrador del usuario.
  const formQuick = $('#quick-form');
  const defaultTip = $('[data-message]',formQuick).placeholder;
  function quoteHelp(form){
    const choice = $('[data-choice]',form);
    $('[data-message]',form).placeholder = servicios.find(s => s.key===choice.value)?.tip || defaultTip;
  }
  $$('[data-quote]').forEach(button=> button.addEventListener('click',()=> {
    const select = $('[data-choice]',formQuick);
    if (button.dataset.quote && select.value !== button.dataset.quote) {
      select.value = button.dataset.quote;
      $('[data-message]',formQuick).value='';
    }
    quoteHelp(formQuick);
    showDialog('cotizar',button);
  }));
  $$('.quote-form').forEach(form=>{
    const select = $('[data-choice]',form);
    const message = $('[data-message]',form);
    select.addEventListener('change',()=>quoteHelp(form));
    message.addEventListener('input',()=>message.setCustomValidity(''));
    form.addEventListener('submit',event=>{
      const name = $('[data-name]',form)?.value.trim();
      const details = message.value.trim();
      const service = servicios.find(s=>s.key===select.value);
      if (!details && message.required) {
        event.preventDefault();
        message.setCustomValidity('Escribe una breve descripción de tu proyecto.');
        message.reportValidity();
        return;
      }
      const saludo = 'Hola, ADSP.' + (name ? ' Soy '+name+'.' : '');
      const consulta = service ?
        (service.key==='maestra' ? 'Me interesa conocer el registro escolar ELINE.' : 'Quisiera una cotización para el servicio de '+service.name.toLocaleLowerCase('es-DO')+'.') :
        'Quisiera orientación para cotizar un servicio.';
      $('input[name="text"]',form).value = saludo+' '+consulta+(details?'\n\n'+details:'');
    });
  });

  // Información institucional y galerías.
  const tabs = $$('[role="tab"]');
  function selectTab(button) {
    tabs.forEach(tab => {
      const active = tab === button;
      tab.setAttribute('aria-selected',String(active));
      tab.tabIndex = active?0:-1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    });
  }
  tabs.forEach(tab => tab.addEventListener('click',()=>selectTab(tab)));
  arrows($('.little-tabs'),step=>{
    const next = tabs[wrap(tabs.indexOf(document.activeElement)+step,tabs.length)];
    selectTab(next); next.focus();
  });
  function gallery(view,buttons,attr) {
    const items = $$('figure',view);
    let current = 0;
    const render = n => {
      current=wrap(n,items.length);
      items.forEach((item,i)=>{ item.hidden = i!==current; });
    };
    const advance = step => render(current+step);
    const parent=view.parentElement;
    buttons.forEach(b=>b.addEventListener('click',()=>advance(Number(b.dataset[attr]))));
    arrows(parent,advance);
    swipe(view,advance);
    return render;
  }
  const selectPhoto = gallery($('.gallery-views'),$$('[data-photo]'),'photo');
  $('[data-gallery]').addEventListener('click',event=>{
    selectPhoto(0);
    showDialog('galeria',event.currentTarget);
  });

  // Piloto de primaria. Un solo ejemplo ficticio en memoria, sin registro en servidor.
  function fitPanel(fit) {
    const shot = $('.shot-scroll');
    shot.classList.toggle('fitted',fit);
    $('#fit-panel').setAttribute('aria-pressed',String(fit));
    $('#fit-panel').textContent = fit ? 'Ampliar imagen' : 'Ajustar imagen';
    $('.zoom-toolbar span').textContent = fit ? 'Panel completo' : 'Desliza para recorrer el panel';
    shot.scrollLeft= fit ? 0 : Math.min(204,shot.scrollWidth-shot.clientWidth);
    shot.scrollTop = 0;
  }
  $('#fit-panel').addEventListener('click',()=>fitPanel(!$('.shot-scroll').classList.contains('fitted')));
  const steps = ['Pasa lista','Registra las calificaciones','Revisa la observación','Comprueba el boletín'];
  const demoPanes=$$('.demo-pane');
  const defaultNote = $('#observation').defaultValue;
  const demoNext = $('#demo-next');
  const demoPrev = $('#demo-prev');
  let step = 0;
  function renderStep(next) {
    step = next;
    $('#step-index').textContent='Paso '+(step+1)+' de 4';
    $('#step-title').textContent=steps[step];
    $$('.step-track i').forEach((el,i)=>el.classList.toggle('on',i<=step));
    demoPanes.forEach((el,i)=>{el.hidden=i!==step});
    demoPrev.hidden = step===0;
    $('span',demoNext).textContent = ['Continuar','Continuar','Aprobar y revisar','Finalizar'][step];
    if (step===3) {
      $('#final-attendance').textContent=$('#attendance').value;
      $('#final-grade').textContent='85 · 88 · 90 · '+Number($('#grade').value);
      $('#final-note').textContent=$('#observation').value.trim();
    }
    if ($('#piloto').open) {
      $('#piloto').scrollTop = 0;
      $('#pilot-title').focus({preventScroll:true});
    }
  }
  function resetDemo() {
    $('#attendance').selectedIndex = 0;
    $('#grade').value='92';
    $('#observation').value=defaultNote;
    $('#observation').setCustomValidity('');
    $('#final-attendance').textContent=$('#final-grade').textContent=$('#final-note').textContent='';
    renderStep(0);
  }
  $$('[data-pilot]').forEach(button => button.addEventListener('click',() => {
    resetDemo();
    showDialog('piloto',button);
  }));
  $('#piloto').addEventListener('close',resetDemo);
  demoPrev.addEventListener('click',()=>renderStep(Math.max(0,step-1)));
  $('#observation').addEventListener('input',e=>e.target.setCustomValidity(''));
  demoNext.addEventListener('click',()=>{
    if (step===1 && !$('#grade').reportValidity()) return;
    if (step===2) {
      const observation=$('#observation');
      if (!observation.value.trim()) observation.setCustomValidity('Escribe una observación antes de aprobarla.');
      if (!observation.reportValidity()) return;
    }
    if (step<3) renderStep(step+1);
    else $('#piloto').close();
  });

})();
