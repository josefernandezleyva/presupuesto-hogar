import { interpretar } from '../js/dictado.js';
const categorias=[{id:'c1',nombre:'Taxi y movilidad',grupo:'Transporte'},{id:'c2',nombre:'Supermercado',grupo:'Alimentación'},{id:'c3',nombre:'Restaurantes',grupo:'Alimentación'},{id:'c4',nombre:'Transporte',grupo:'Vacaciones'},{id:'c5',nombre:'Salud',grupo:'Hogar'},{id:'c6',nombre:'Combustible',grupo:'Transporte'}];
const personas=[{id:'p1',nombre:'José Luis Fernández',alias:'José'},{id:'p2',nombre:'Mayra Pérez',alias:'Mayra'}];
const historial=[{nota:'Wong',categoria_id:'c2'},{nota:'Wong',categoria_id:'c2'},{nota:'Wong semanal',categoria_id:'c2'},{nota:'Vivanda',categoria_id:'c2'},{nota:'Uber al trabajo',categoria_id:'c1'},{nota:'Pasajes Cusco',categoria_id:'c4'},{nota:'Gasolina',categoria_id:'c6'}];
const o={hoy:'2026-12-16',categorias,personas,yo:'p1',historial}; // miércoles
let fallos=0; const t=(txt,esp)=>{const r=interpretar(txt,o); const ok=Object.entries(esp).every(([k,v])=>JSON.stringify(r[k])===JSON.stringify(v)||(k==='cat'&&r.candidatos[0]?.id===v)||(k==='ambiguo'&&r.seguro===!v)); if(!ok){fallos++;console.log('FALLA',JSON.stringify(txt),'→',JSON.stringify({monto:r.monto,moneda:r.moneda,fecha:r.fecha,pag:r.pagado_por,nota:r.nota,seguro:r.seguro,cand:r.candidatos}),'esperado',JSON.stringify(esp));} else console.log('ok  ',JSON.stringify(txt),'→',r.monto,r.moneda,r.fecha,r.pagado_por,JSON.stringify(r.nota),r.candidatos[0]?.id,r.seguro);};
t('8.90 taxi',{monto:8.9,nota:'Taxi',cat:'c1'});
t('8,90 taxis',{monto:8.9,nota:'Taxis',cat:'c1'});
t('ocho con noventa taxi',{monto:8.9,cat:'c1'});
t('ocho con 90 taxi',{monto:8.9,cat:'c1'});
t('veinte soles taxi',{monto:20,moneda:'PEN',cat:'c1'});
t('ciento veinte soles en Wong',{monto:120,moneda:'PEN',nota:'Wong',cat:'c2',seguro:true});
t('gasté 45 soles en Wong ayer pagó Mayra',{monto:45,moneda:'PEN',fecha:'2026-12-15',pagado_por:'p2',nota:'Wong',cat:'c2'});
t('cincuenta dólares en el restaurante',{monto:50,moneda:'USD',cat:'c3'});
t('1,250.50 soles supermercado',{monto:1250.5,cat:'c2'});
t('1250 soles supermercado',{monto:1250,cat:'c2'});
t('dos mil quinientos soles salud',{monto:2500,cat:'c5'});
t('15 dólares uber al trabajo el lunes',{monto:15,moneda:'USD',fecha:'2026-12-14',cat:'c1'});
t('30 soles gasolina el 10 de diciembre',{monto:30,fecha:'2026-12-10',cat:'c6'});
t('taxi 12 soles el 5',{monto:12,fecha:'2026-12-05'});
t('pagué 60 soles en farmacia',{monto:60,pagado_por:'p1'});
t('anteayer 7.50 taxi',{monto:7.5,fecha:'2026-12-14'});
t('transporte 40 soles',{monto:40});
t('$25 cena',{monto:25,moneda:'USD'});
t('45',{monto:45});
t('taxi',{monto:null,cat:'c1'});
t('pasajes a cusco 300 soles',{monto:300,cat:'c4'});
t('mayra pagó 80 soles en wong',{monto:80,pagado_por:'p2'});

// Más casos
t('cuarenta y cinco con cincuenta soles menú',{monto:45.5,moneda:'PEN'});
t('3 dólares 50 taxi',{monto:3.5,moneda:'USD'});
t('gasté 100 soles en la farmacia hoy',{monto:100,fecha:'2026-12-16'});
t('ocho noventa taxi',{monto:8.9,cat:'c1'});
t('doce cincuenta menú',{monto:12.5});
t('cuarenta y cinco cincuenta wong',{monto:45.5});
t('8 90 taxi',{monto:8.9});
t('ciento veinte soles',{monto:120});
t('dos mil quinientos',{monto:2500});
t('veinte soles 3 personas',{monto:20});
// 3.8.2 · el motivo ayuda a elegir la categoría (grupo Vacaciones)
{
  const cs=[{id:'tx',nombre:'Taxi y movilidad',grupo:'Transporte'},{id:'tv',nombre:'Transporte',grupo:'Vacaciones'},{id:'me',nombre:'Menú',grupo:'Alimentación'},{id:'al',nombre:'Alimentos',grupo:'Vacaciones'},{id:'di',nombre:'Diversión',grupo:'Ocio y suscripciones'}];
  const oo={hoy:'2026-12-16',categorias:cs,personas:[],historial:[]};
  const casos=[['8.90 taxi por viaje',['tx','tv'],false,'Taxi por viaje'],['8.90 taxi',['tx'],true,'Taxi'],['8.90 taxi de ocio',['tx'],true,'Taxi de ocio'],['45 menú en el viaje',['me','al'],false,'Menú en el viaje']];
  for (const [txt,ids,seg,nota] of casos){ const r=interpretar(txt,oo); const okc=ids.every((id,i)=>r.candidatos[i]?.id===id) && r.seguro===seg && r.nota===nota; if(!okc){fallos++;console.log('FALLA',txt,JSON.stringify(r.candidatos),r.seguro,r.nota);} else console.log('ok  ',txt,'→',r.nota,ids.join('/'),seg); }
}
if (fallos) process.exit(1);
