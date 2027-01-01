import {criarNuvem} from './nuvem.js';
const $=s=>document.querySelector(s),som=$('#som');
let db,faixas=[],aba='todas',plAtual=null,fila=[],atual=null,alea=false,rep=false,busca='',eps=[],url;
// "marcas" = favoritas e playlists. Guardam o NOME das músicas, por isso valem em qualquer aparelho.
let marcas=[];
try{marcas=JSON.parse(localStorage.getItem('meusom-marcas'))||[]}catch(e){}
const guardar=()=>{try{localStorage.setItem('meusom-marcas',JSON.stringify(marcas))}catch(e){aviso('Não consegui salvar neste aparelho.')}};
const listas=()=>marcas.filter(m=>m.tipo==='pl').sort((a,b)=>a.nome.localeCompare(b.nome));
const idFav=n=>'fav-'+encodeURIComponent(n).slice(0,500);
const ehFav=n=>marcas.some(m=>m.id===idFav(n));
// Nome editado: também vale pelo nome do arquivo, então sincroniza e volta se a música for adicionada de novo.
const idNome=n=>'nome-'+encodeURIComponent(n).slice(0,500);
const editado=n=>marcas.find(m=>m.id===idNome(n));
const rotuloDe=n=>{const e=editado(n);return e?(e.artista?e.artista+' - ':'')+e.titulo:n};
function gravarMarca(m){marcas=marcas.filter(x=>x.id!==m.id).concat(m);guardar();nuvem.mudou(m.id,m)}
function apagarMarca(id){marcas=marcas.filter(x=>x.id!==id);guardar();nuvem.mudou(id,null)}

const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const st=(n,m)=>db.transaction(n,m).objectStore(n);
const salvar=(n,v)=>req(st(n,'readwrite').put(v)),apagar=(n,k)=>req(st(n,'readwrite').delete(k));
const aviso=t=>$('#msg').textContent=t;
async function carregar(){faixas=await req(st('faixas').getAll());tela();retomarUltima()}

// Continuar de onde parou (fica só neste aparelho).
let retomar=null,jaRetomou=false,gravadoEm=0;
function lembrar(){const f=faixas.find(x=>x.id===atual);if(!f)return;
  try{localStorage.setItem('meusom-ultima',JSON.stringify({nome:f.nome,t:retomar??som.currentTime,fila:fila.map(i=>faixas.find(x=>x.id===i)?.nome).filter(Boolean)}))}catch(e){}}
function retomarUltima(){if(jaRetomou||atual)return;jaRetomou=true;
  let u;try{u=JSON.parse(localStorage.getItem('meusom-ultima'))}catch(e){}
  const f=u&&faixas.find(x=>x.nome===u.nome);if(!f)return;
  fila=(u.fila||[]).map(n=>faixas.find(x=>x.nome===n)?.id).filter(i=>i!==undefined);
  if(!fila.includes(f.id))fila=faixas.map(x=>x.id);
  retomar=u.t||0;preparar(f);itens()}
function preparar(f){atual=f.id;URL.revokeObjectURL(url);url=URL.createObjectURL(f.blob);som.src=url;
  $('#disco').style.setProperty('--c',cor(f.nome));mostrarAgora()}
function mostrarAgora(){const f=faixas.find(x=>x.id===atual);if(!f)return;
  $('#agora').textContent=rotuloDe(f.nome);
  if('mediaSession'in navigator){const [t,a]=partes(f.nome);navigator.mediaSession.metadata=new MediaMetadata({title:t,artist:a||'Meu Som'})}}
som.addEventListener('loadedmetadata',()=>{if(retomar!=null){som.currentTime=retomar<som.duration-2?retomar:0;retomar=null}});
som.addEventListener('pause',lembrar);addEventListener('pagehide',lembrar);
som.addEventListener('timeupdate',()=>{if(Date.now()-gravadoEm>3000){gravadoEm=Date.now();lembrar()}});

// Passa favoritas e playlists da versão antiga para o formato novo (uma vez só).
async function migrar(){
  if(localStorage.getItem('meusom-migrado'))return;
  const antigas=await req(st('listas').getAll()),todas=await req(st('faixas').getAll());
  for(const f of todas)if(f.fav&&!ehFav(f.nome))gravarMarca({id:idFav(f.nome),tipo:'fav',nome:f.nome});
  for(const l of antigas)gravarMarca({id:'pl-'+l.id+'-'+Math.random().toString(36).slice(2,8),tipo:'pl',nome:l.nome,musicas:l.ids.map(i=>todas.find(f=>f.id===i)?.nome).filter(Boolean)});
  localStorage.setItem('meusom-migrado','1');
}

function el(tag,txt,fn){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(fn)e.onclick=fn;return e}
const ICONE={coracao:'<path d="M12 20s-8-4.6-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.400-8 11-8 11z"/>',mais:'<path d="M4 6h12M4 11h12M4 16h7M18 14v7M14.500 17.500h7"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',pontos:'<path d="M12 5.5v.01M12 12v.01M12 18.5v.01" stroke-width="3.2"/>',cima:'<path d="m6 14 6-6 6 6"/>',baixo:'<path d="m6 10 6 6 6-6"/>'};
function botao(icone,rotulo,fn){const b=el('button',null,fn);b.className='ic';b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE[icone]}</svg>`;b.setAttribute('aria-label',rotulo);b.title=rotulo;return b}
const partes=n=>{const e=editado(n);if(e)return [e.titulo,e.artista];const i=n.indexOf(' - ');return i<0?[n,'']:[n.slice(i+3),n.slice(0,i)]};
const cor=n=>{let h=0;for(const c of n)h=(h*31+c.charCodeAt(0))%360;return `hsl(${h} 55% 48%)`};
const limpo=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const playlist=()=>marcas.find(l=>l.id===plAtual);

// Lista da seção atual: [{nome, f}] onde f pode faltar neste aparelho.
function itensDaSecao(){
  let v;
  if(aba==='pl')v=(playlist()?.musicas||[]).map(n=>({nome:n,f:faixas.find(f=>f.nome===n)}));
  else if(aba==='fav'){v=faixas.filter(f=>ehFav(f.nome)).map(f=>({nome:f.nome,f}));
    for(const m of marcas)if(m.tipo==='fav'&&!faixas.some(f=>f.nome===m.nome))v.push({nome:m.nome})}
  else v=faixas.map(f=>({nome:f.nome,f}));
  return v.filter(x=>limpo(x.nome+' '+rotuloDe(x.nome)).includes(limpo(busca)));
}
const tocaveis=()=>itensDaSecao().filter(x=>x.f).map(x=>x.f.id);

function tela(){
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.aba===aba?'page':'false'));
  $('#secao').textContent={todas:'Músicas',fav:'Favoritas',pl:'Playlists',pod:'Podcasts'}[aba];
  const h=$('#ferr');h.textContent='';
  if(aba==='pod'){const f=el('form');const i=el('input');i.type='url';i.placeholder='Cole o link do feed RSS';i.setAttribute('aria-label','Link do feed RSS');
    f.onsubmit=e=>{e.preventDefault();feed(i.value.trim())};f.append(i,el('button','Buscar'));h.append(f)}
  else if(aba==='pl'){const chips=el('div');chips.className='chips';
    for(const l of listas()){const b=el('button',l.nome,()=>{plAtual=l.id;tela()});b.setAttribute('aria-pressed',l.id===plAtual);chips.append(b)}
    const nova=el('button','+ Nova playlist',()=>novaPl());nova.className='nova';chips.append(nova);h.append(chips);
    if(playlist()){const ren=el('button','Renomear',()=>renomear());ren.className='sutil';h.append(ren);const del=el('button','Excluir esta playlist',()=>{if(confirm('Excluir esta playlist?')){apagarMarca(plAtual);plAtual=null;tela()}});del.className='sutil';h.append(del)}}
  else{const r=el('div');r.className='linha';const i=el('input');i.type='search';i.placeholder='Buscar pelo nome';i.setAttribute('aria-label','Buscar pelo nome');i.value=busca;i.oninput=()=>{busca=i.value;itens()};
    const add=el('button','Adicionar músicas',()=>$('#arq').click());add.className='pri';r.append(i,add);h.append(r)}
  itens()}

function itens(){const u=$('#lista');u.textContent='';u.className=aba==='pl'?'ordem':'';$('#nota').hidden=aba!=='todas'||!faixas.length;
  if(aba==='pod'){eps.forEach(e=>{const li=el('li'),s=el('span',e.nome);s.className='nome';li.append(s,el('button','Baixar',()=>baixar(e)));u.append(li)});return}
  const v=itensDaSecao();
  for(const {nome,f} of v){const li=el('li');if(f&&f.id===atual)li.className='tocando';if(!f)li.className='falta';
    const [t,a]=partes(nome);
    const b=el('button',null,()=>{if(!f)return aviso('Essa música não está neste aparelho. Toque em Músicas e adicione o arquivo.');fila=tocaveis();tocar(f.id)});b.className='faixa';
    const d=el('i');d.className='mini';d.style.setProperty('--c',cor(nome));
    const txt=el('span');txt.append(el('strong',t),el('small',f?a:'não está neste aparelho'));b.append(d,txt);li.append(b);
    const fav=botao('coracao',ehFav(nome)?'Tirar das favoritas':'Favoritar',()=>{ehFav(nome)?apagarMarca(idFav(nome)):gravarMarca({id:idFav(nome),tipo:'fav',nome});itens()});
    fav.setAttribute('aria-pressed',ehFav(nome));li.append(fav);
    if(aba!=='pl')li.append(botao('mais','Adicionar a uma playlist',()=>addPl(nome)));
    if(aba==='pl'){const i=u.children.length;
      for(const [icone,rotulo,d] of [['cima','Subir',-1],['baixo','Descer',1]]){const m=botao(icone,rotulo,()=>mover(i,d));m.disabled=i+d<0||i+d>=v.length;li.append(m)}
      li.append(botao('x','Tirar da playlist',()=>{const l=playlist();gravarMarca({...l,musicas:l.musicas.filter(n=>n!==nome)});itens()}))}
    else li.append(botao('pontos','Mais opções',()=>opcoes(nome,f)));
    u.append(li)}
  if(!v.length){const li=el('li',{todas:'Adicione músicas do aparelho para começar. No computador, você também pode arrastar os arquivos para cá.',fav:'Toque no coração de uma música para ela aparecer aqui.',pl:playlist()?'Playlist vazia. Adicione músicas pela aba Músicas.':'Escolha uma playlist ou crie uma nova.'}[aba]);li.className='vazio';u.append(li)}}

// Janela simples para criar e escolher playlists (no lugar dos avisos do navegador).
const dlg=$('#dlg');
function janela(titulo,...filhos){dlg.textContent='';const fechar=el('button','Cancelar',()=>dlg.close());fechar.type='button';fechar.className='sutil';dlg.append(el('h2',titulo),...filhos,fechar);if(!dlg.open)dlg.showModal()}
function novaPl(musica){
  const f=el('form'),i=el('input');i.required=true;i.placeholder='Nome da playlist';i.setAttribute('aria-label','Nome da playlist');
  const ok=el('button','Criar');ok.className='pri';f.append(i,ok);
  f.onsubmit=e=>{e.preventDefault();const nome=i.value.trim();if(!nome)return;
    const l={id:'pl-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),tipo:'pl',nome,musicas:musica?[musica]:[]};
    gravarMarca(l);dlg.close();if(musica)aviso('Adicionada em '+nome);else plAtual=l.id;tela()};
  janela('Nova playlist',f);i.focus()}
function renomear(){const l=playlist();if(!l)return;
  const f=el('form'),i=el('input');i.required=true;i.value=l.nome;i.setAttribute('aria-label','Novo nome');
  const ok=el('button','Salvar');ok.className='pri';f.append(i,ok);
  f.onsubmit=e=>{e.preventDefault();const nome=i.value.trim();if(!nome)return;gravarMarca({...l,nome});dlg.close();tela()};
  janela('Renomear playlist',f);i.select()}
function addPl(nome){
  if(!listas().length)return novaPl(nome);
  const d=el('div');d.className='escolhas';
  for(const l of listas())d.append(el('button',l.nome,()=>{if(!l.musicas.includes(nome))gravarMarca({...l,musicas:[...l.musicas,nome]});dlg.close();aviso('Adicionada em '+l.nome)}));
  d.append(el('button','+ Nova playlist',()=>novaPl(nome)));
  janela('Adicionar a qual playlist?',d)}

function mover(i,d){const l=playlist();if(!l)return;const antes=tocaveis(),m=[...l.musicas];
  [m[i],m[i+d]]=[m[i+d],m[i]];gravarMarca({...l,musicas:m});
  if(fila.join()===antes.join())fila=tocaveis();itens();
  const b=$('#lista').children[i+d]?.querySelector(`[aria-label="${d<0?'Subir':'Descer'}"]`);if(b&&!b.disabled)b.focus()}
function opcoes(nome,f){const d=el('div');d.className='escolhas';
  d.append(el('button','Editar título e artista',()=>editar(nome)));
  if(f)d.append(el('button','Remover do aparelho',()=>{dlg.close();remover(f)}));
  janela(rotuloDe(nome),d)}
function editar(nome){const [t,a]=partes(nome);
  const campo=(rotulo,valor)=>{const l=el('label',rotulo),i=el('input');i.value=valor;i.maxLength=120;l.append(i);return [l,i]};
  const [lt,it]=campo('Título',t),[la,ia]=campo('Artista',a);it.required=true;
  const f=el('form'),ok=el('button','Salvar');ok.className='pri';f.className='editar';f.append(lt,la,ok);
  const pronto=()=>{dlg.close();mostrarAgora();itens()};
  if(editado(nome)){const v=el('button','Voltar ao nome do arquivo',()=>{apagarMarca(idNome(nome));pronto()});v.type='button';f.append(v)}
  f.onsubmit=e=>{e.preventDefault();const titulo=it.value.trim(),artista=ia.value.trim();if(!titulo)return;
    if(titulo!==t||artista!==a)gravarMarca({id:idNome(nome),tipo:'nome',nome,titulo,artista});pronto()};
  janela('Editar música',f);it.focus()}
async function remover(f){if(!confirm('Remover "'+f.nome+'" do app?'))return;await apagar('faixas',f.id);carregar()}
function tocar(id){const f=faixas.find(x=>x.id===id);if(!f)return;retomar=null;preparar(f);
  som.play().catch(()=>aviso('Não consegui tocar esse arquivo.'));lembrar();itens()}
function pular(d){if(!fila.length)return;let i=fila.indexOf(atual)+d;
  if(alea&&fila.length>1){do{i=Math.floor(Math.random()*fila.length)}while(fila[i]===atual)}
  tocar(fila[(i+fila.length)%fila.length])}
const alternar=()=>{if(!som.src){const v=tocaveis();if(v.length){fila=v;tocar(v[0])}}else som.paused?som.play():som.pause()};
$('#play').onclick=alternar;$('#prox').onclick=()=>pular(1);$('#ant').onclick=()=>pular(-1);
$('#alea').onclick=e=>{alea=!alea;e.currentTarget.setAttribute('aria-pressed',alea)};
$('#rep').onclick=e=>{rep=!rep;e.currentTarget.setAttribute('aria-pressed',rep)};
$('#vol').oninput=e=>som.volume=e.target.value/100;
const estado=t=>{document.body.classList.toggle('tocando-agora',t);$('#play').setAttribute('aria-label',t?'Pausar':'Tocar')};
som.onplay=()=>estado(true);som.onpause=()=>estado(false);
som.onended=()=>{if(rep||alea||fila.indexOf(atual)<fila.length-1)pular(1)};
const mm=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
som.ontimeupdate=()=>{const p=som.currentTime/som.duration||0;$('#barra').value=p*1000;$('#barra').style.setProperty('--p',p*100+'%');$('#tempo').textContent=mm(som.currentTime)+' / '+mm(som.duration)};
$('#barra').oninput=e=>{if(som.duration)som.currentTime=e.target.value/1000*som.duration};
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.closest('input,button,dialog')){e.preventDefault();alternar()}});
if('mediaSession'in navigator){const m=navigator.mediaSession;m.setActionHandler('play',()=>som.play());m.setActionHandler('pause',()=>som.pause());
  m.setActionHandler('nexttrack',()=>pular(1));m.setActionHandler('previoustrack',()=>pular(-1))}

// Mesmo nome e mesmo tamanho = mesma música.
const chave=(nome,blob)=>nome+'|'+blob.size;
const jaTem=async()=>new Set((await req(st('faixas').getAll())).map(f=>chave(f.nome,f.blob)));
async function adicionar(arquivos){let n=0,rep=0;try{const tem=await jaTem();
  for(const a of arquivos){const nome=a.name.replace(/\.[^.]+$/,'');if(tem.has(chave(nome,a))){rep++;continue}
    await salvar('faixas',{nome,blob:a,fav:false});tem.add(chave(nome,a));n++}
  aviso(n+' arquivo(s) adicionado(s).'+(rep?' '+rep+' já estava(m) no app.':''))}
  catch{aviso('Faltou espaço no aparelho. Adicionados: '+n)}navigator.storage?.persist?.();carregar()}
$('#arq').onchange=async e=>{await adicionar([...e.target.files]);e.target.value=''};
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();const a=[...e.dataTransfer.files].filter(f=>/^audio\/|mp4$/.test(f.type));if(a.length&&db)adicionar(a)});
async function feed(link){if(!link)return;if(/youtube\.com|youtu\.be/i.test(link))return aviso('Links do YouTube não são aceitos. Use o feed RSS do podcast.');
  aviso('Buscando...');try{const r=await fetch(link);if(!r.ok)throw 0;const x=new DOMParser().parseFromString(await r.text(),'text/xml');
  eps=[...x.querySelectorAll('item')].slice(0,50).map(i=>({nome:i.querySelector('title')?.textContent||'Episódio',url:i.querySelector('enclosure')?.getAttribute('url')})).filter(e=>e.url);
  aviso(eps.length?eps.length+' episódio(s).':'Nenhum episódio com áudio nesse link.');itens()}
  catch{aviso('Não consegui abrir o feed. Confira o link; alguns servidores bloqueiam o navegador.')}}
async function baixar(e){aviso('Baixando '+e.nome+'...');try{const r=await fetch(e.url);if(!r.ok)throw 0;const blob=await r.blob();
  if((await jaTem()).has(chave(e.nome,blob)))return aviso('Esse episódio já está na aba Músicas.');
  await salvar('faixas',{nome:e.nome,blob,fav:false});
  faixas=await req(st('faixas').getAll());aviso('Baixado. Está na aba Músicas.')}
  catch{aviso('O servidor bloqueou o download aqui. Baixe o arquivo por fora e use Adicionar.')}}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{aba=b.dataset.aba;busca='';aviso('');tela()});

let nuvem;
const o=indexedDB.open('meusom',1);o.onupgradeneeded=()=>{for(const n of['faixas','listas'])o.result.createObjectStore(n,{keyPath:'id',autoIncrement:true})};
o.onsuccess=async()=>{db=o.result;
  const pendentes=[];nuvem={mudou:(...a)=>pendentes.push(a)};
  try{await migrar()}catch(e){console.warn(e)}
  nuvem=criarNuvem({app:'meusom',colecao:'musica',botao:$('#conta'),locais:()=>marcas,
    aplicar:lista=>{marcas=lista.filter(m=>m&&m.id&&typeof m.nome==='string'&&(m.tipo==='fav'||(m.tipo==='pl'&&Array.isArray(m.musicas))||(m.tipo==='nome'&&typeof m.titulo==='string')));guardar();mostrarAgora();if(db&&aba!=='pod'&&!document.activeElement?.matches('#ferr input'))tela();else itens()}});
  for(const a of pendentes)nuvem.mudou(...a);
  carregar()};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
