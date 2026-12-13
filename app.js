"use strict";
const $ = id => document.getElementById(id);
const rows = snapshot.rows;
let en=false;
const t = label => en && Object.prototype.hasOwnProperty.call(english,label) ? english[label] : label;
const lang = (zh,eng)=>en?eng:zh;
const money = v => en && Number.isFinite(v) ? fmt(v/10,3) : fmt(v);
const unit = r => r.usd?lang("亿美元","USD bn"):lang("亿元","CNY bn");
const amount = (v,r) => en ? (r.usd?"$":"¥")+money(v)+"B" : money(v)+" "+unit(r);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => "&#" + ch.charCodeAt(0) + ";");
const fmt = (n, digits=2) => Number.isFinite(n) ? n.toLocaleString(lang("zh-CN","en-US"), {minimumFractionDigits:digits,maximumFractionDigits:digits}) : "—";
const pct = n => Number.isFinite(n) ? fmt(n*100,1)+"%" : "—";
const points = n => Number.isFinite(n) ? fmt(n*100,1)+lang(" 个百分点"," pp") : "—";
const link = f => f && f[1].startsWith("https://") ? '<a target="_blank" rel="noopener" href="'+esc(f[1])+'">'+esc(f[0])+' ↗</a>' :t("待核实");
const metrics = data => '<div class="numbers">'+data.map(([key,v])=>'<div><small>'+t(key)+'</small><strong>'+v+'</strong></div>').join("")+'</div>';
const table = (head,body) => '<div class="grid"><table><thead><tr>'+head.map(h=>'<th>'+t(h)+'</th>').join("")+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const rank = ["价格复核","质量与回撤","质量观察","轻资产观察","先查风险","专项研究","继续观察"];
const groups = {
  "全部":()=>true, "质量与回撤":r=>r.quality && r.pullback, "经营承压":r=>r.quality && r.trough,
  "双重承压":r=>r.quality && r.pullback && r.trough, "质量初筛":r=>r.quality,
  "低于基准":r=>r.quality && r.cap>0 && r.values[1]>r.cap, "价格复核":r=>r.below, "轻资产观察":r=>r.group==="轻资产观察",
  "先查风险":r=>r.group==="先查风险", "专项研究":r=>r.group==="专项研究"
};
const methods = {
  "常规经营":["主营利润与现金流互证。用零增长情景检查价格中包含多少扩张预期。","若连续两期回款慢于收入，或维持性投入持续增加，重新评估现金创造能力。"],
  "新上市":["从招股书追溯经营历史，用上市后股本、受限资金和净募资重建股权价值。","若募资已被项目承诺锁定，或后续发行摊薄每股价值，重算现金与股数。"],
  "周期经营":["对照跨周期利润率与当前利润率，用产能利用率、售价和库存验证供需。五年中位数可能只覆盖半轮周期。","若同行恢复而本企业继续丢失份额，或新增产能回报低于资金成本，放弃简单均值回归。"],
  "科技成长":["核实复购、研发费用化和客户集中度，用反向 DCF 检查市场所要求的利润率。","若增长依赖持续补贴、频繁增发或研发资本化，核查每股现金流与客户留存。"],
  "转盈与融资":["先评估不融资时的现金跑道，再测试转盈时间、融资缺口与失败情景。","若资金先于盈利拐点耗尽，需按新融资条款重算稀释。"],
  "地产项目":["按项目核实可回收资产，扣税费、交付成本、优先债务与担保。","受限资金不能调拨或项目延期时，重新评估偿付能力。"],
  "金融分部":["核实普通股资本、信用损失和分红约束，采用剩余收益法或分部估值。","若拨备不足或需要补充资本，重新估算普通股净资产和可持续 ROE。"],
  "研发管线":["按管线和授权权益分拆风险调整净现值，已承诺的研发支出单独计算。","若节点延期、授权条件变化或融资早于里程碑，重估概率和稀释。"],
  "美股专用":["使用美元专用情景，复核股份支付、数据中心投入和稀释后每股现金。","若新增资本投入不能改善长期自由现金流，下调稳定回报假设。"]
};
const sortZh={
  value:["先看质量，再按偏弱估值差排序","质量过关且通过三项价格检验的优先，其次看其他质量过关的公司。层内按偏弱估值 ÷ 市值 − 1 降序，再看 ROIC。缺少同日估值的随后列出。其余按复核分组和代码排列。"],
  review:["分组优先，同组按代码升序","顺序为"+rank.join(" → ")+"。同组内的先后与折价、回撤大小无关。"],
  base:["基准估值相对市值，从高到低","基准估值 ÷ 可比市值 − 1。正值表示估值高于市值。仅比较同日估值，缺失或不可比的排在最后。"],
  weak:["偏弱估值相对市值，从高到低","偏弱估值 ÷ 可比市值 − 1。仅比较同日估值，缺失或不可比的排在最后。"],
  cap:["人民币在前，美元在后","同一币种内按可比市值降序，未核实的排在最后。"],
  drawdown:["三年市值回撤，从大到小","以周度市值高点为参照。回撤越深，排名越靠前。"],
  median_roic:["五年 ROIC 中位数，从高到低","使用至少四个有效年度的经营资本回报率。"],
  code:["证券代码升序","按证券代码或美股代码排列。"]
};
function englishSortHelp(){return {
  value:["Quality first, then bear-case gap","Quality companies passing all three price tests come first. Within each tier, rank by bear-case value divided by market cap minus one, then by ROIC. Missing same-day estimates follow. Other companies appear by group and ticker."],
  review:["Group first, then ticker","Order by "+rank.map(k=>english[k]).join(" → ")+". Discounts and drawdowns do not affect the order within groups."],
  base:["Base-case gap, highest first","Base value divided by market cap minus one. Positive means the estimate exceeds market cap. Missing or mismatched dates come last."],
  weak:["Bear-case gap, highest first","Bear-case value divided by market cap minus one. Missing or mismatched dates come last."],
  cap:["CNY first, then USD","Rank by market cap within each currency. Unverified figures come last."],
  drawdown:["Deepest drawdown first","Measured from the peak weekly market cap over three years."],
  median_roic:["Highest median ROIC first","Median operating ROIC over the last five fiscal years, with at least four usable observations."],
  code:["Ticker, ascending","Sorted by security code or US ticker."]
};}
let sortHelp=sortZh;
const relative=(r,i)=>r.cap>0 && r.modelDate===r.date && Number.isFinite(r.values[i])?r.values[i]/r.cap-1:null;
const comparison=(r,sort)=>relative(r,sort==="weak"||sort==="value"?0:1);
const descending=(a,b)=>(b??-Infinity)-(a??-Infinity);
function priceChecks(r){
  if(!r.quality || relative(r,0)==null || !Number.isFinite(r.power) || !Number.isFinite(r.stress))return null;
  return [r.values[0],r.power,r.stress].filter(v=>v>r.cap).length;
}
function tier(r){
  if(!r.quality)return 3;
  if(relative(r,0)==null)return 2;
  return r.below && priceChecks(r)===3?0:1;
}
function compareRows(a,b,sort){
  const code=a.code.localeCompare(b.code);
  const review=rank.indexOf(a.group)-rank.indexOf(b.group)||code;
  const roic=descending(a.median_roic,b.median_roic)||code;
  if(sort==="value"){
    const first=tier(a),second=tier(b);
    if(first!==second)return first-second;
    if(first===3)return review;
    return descending(relative(a,0),relative(b,0))||roic;
  }
  if(sort==="review")return review;
  if(sort==="base"||sort==="weak")return descending(comparison(a,sort),comparison(b,sort))||roic;
  if(sort==="cap")return Number(a.usd)-Number(b.usd)||descending(a.cap,b.cap)||code;
  if(sort==="drawdown")return (a.drawdown??1)-(b.drawdown??1)||code;
  if(sort==="median_roic")return roic;
  return code;
}
const capText=r=>r.cap!=null?amount(r.cap,r):r.screenCap!=null?lang("参考 ","Est. ")+amount(r.screenCap,r):t("市值待核");
let active="全部", selected, tab=0, series="市值", matches=[];
const storageKey="investing-dashboard.language";
const staticText=[...document.querySelectorAll("title,.brand span,#rules,.intro h1,.intro small,#presets>*,.sr,#sort option,#reset,footer,#guide button,#guide h2,#guide h3,#guide p:not(:last-of-type),#guide a,#guide span")].map(el=>[el,el.textContent]);
const labels=[...document.querySelectorAll("[aria-label]")].map(el=>[el,el.getAttribute("aria-label")]);
$("rules").onclick=()=>$("guide").showModal();
function options(id,title,items) {
  const select=$(id), old=select.value;
  const choices=[...new Set(items)].sort((a,b)=>t(a).localeCompare(t(b),lang("zh","en")));
  select.replaceChildren(new Option(t(title),""), ...choices.map(s=>new Option(t(s),s)));
  select.value=old;
}
function setLanguage(locale){
  const discount=$("discount")?.value, expanded=$("detail").querySelector("details")?.open;
  const scroll=$("list").scrollTop;
  en=locale==="en";
  document.documentElement.lang=lang("zh-CN","en");
  sortHelp=en?englishSortHelp():sortZh;
  for(const button of $("language").querySelectorAll("button"))button.setAttribute("aria-pressed",button.dataset.lang===document.documentElement.lang);
  for(const [el,zh] of staticText)el.textContent=t(zh);
  for(const [el,zh] of labels)el.setAttribute("aria-label",t(zh));
  $("query").placeholder=t("搜索公司或代码");
  $("stamp").textContent=lang("A 股 · ","A-shares · ")+snapshot.date;
  const count=fmt(rows.filter(r=>!r.usd).length,0), us=rows.filter(r=>r.usd);
  $("universe").textContent=count+lang(" 家 A 股 · 筛选市值超 "+fmt(snapshot.threshold,0)+" 亿元　/　"," A-shares · Market cap above CNY "+fmt(snapshot.threshold/10,1)+" bn　/　")+us.length+lang(" 家美股 · "," US stocks · ")+(us[0]?.date||"—");
  options("board","全部板块",rows.map(r=>r.board));
  options("route","全部研究类型",rows.flatMap(r=>r.routes));
  options("industry","全部行业",rows.map(r=>r.industry));
  render(false);
  $("list").scrollTop=scroll;
  if(expanded)$("detail").querySelector("details").open=true;
  if(discount!=null && $("discount")){$("discount").value=discount;$("discount").oninput();}
}
for(const button of $("language").querySelectorAll("button")){
  button.onclick=()=>{
    setLanguage(button.dataset.lang);
    try{localStorage.setItem(storageKey,document.documentElement.lang);}catch{} // Offline or disabled storage
  };
}
function render(reset=true){
  const q=$("query").value.trim().toLowerCase().replaceAll(" ","");
  const filtered=rows.filter(r=>(r.code+r.name).toLowerCase().replaceAll(" ","").includes(q) &&
    (!$("board").value || r.board===$("board").value) && (!$("route").value || r.routes.includes($("route").value)) &&
    (!$("industry").value || r.industry===$("industry").value));
  $("groups").replaceChildren(...Object.entries(groups).map(([k,check])=>{
    const btn=document.createElement("button");
    btn.innerHTML=t(k)+"<b>"+filtered.filter(check).length+"</b>";
    btn.setAttribute("aria-pressed",active===k);
    btn.onclick=()=>{active=k;render();};
    return btn;
  }));
  const sort=$("sort").value;
  $("order").textContent=sortHelp[sort][0];
  $("sortHelp").textContent=sortHelp[sort][1];
  for(const button of $("presets").querySelectorAll("button")){
    button.setAttribute("aria-pressed",active===button.dataset.group && sort===button.dataset.sort);
  }
  matches=filtered.filter(groups[active]).sort((a,b)=>compareRows(a,b,sort));
  if(reset || !matches.includes(selected)) selected=matches[0];
  const label=({value:"偏弱估值差",base:"基准估值差",weak:"偏弱估值差",median_roic:"五年 ROIC 中位数"})[sort]||"三年市值回撤";
  $("count").textContent=matches.length+lang(" 家 · "," results · ")+(sort==="value"?matches.filter(r=>r.quality).length+lang(" 家通过初筛"," quality passes"):t(label));
  $("list").innerHTML=matches.map((r,i)=>{
    const metric=sort==="median_roic"?r.median_roic:label==="三年市值回撤"?r.drawdown:comparison(r,sort);
    const metricLabel=sort==="value" && !r.quality?"未过初筛或不适用":label;
    const indicator=sort==="value" && !r.quality?"—":pct(metric);
    return '<button data-i="'+i+'" aria-pressed="'+(r===selected)+'">'+
      '<div class="spread"><strong><span class="position">'+(i+1)+'</span>'+esc(r.name)+'</strong><span class="amount">'+capText(r)+'</span></div>'+
      '<div class="spread"><span>'+esc(r.code)+' · '+esc(t(r.board))+'</span><span>'+t(r.group)+'</span></div>'+
      '<div class="spread"><span>'+t(metricLabel)+'</span><b class="key'+(metric<0 && indicator!=="—"?" negative":"")+'">'+indicator+'</b></div>'+
      (label!=="三年市值回撤" && r.drawdown!=null?'<div class="spread"><span>'+t("三年市值回撤")+'</span><span>'+pct(r.drawdown)+'</span></div>':'')+'</button>';
  }).join("") || '<p class="empty">'+lang("暂无符合条件的公司","No matches")+'</p>';
  $("list").scrollTop=0;
  detail();
}
$("list").onclick=e=>{
  const b=e.target.closest("button"); if(!b)return;
  $("list").querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
  selected=matches[+b.dataset.i];b.setAttribute("aria-pressed","true");
  detail();if(matchMedia("(max-width:760px)").matches)$("detail").scrollIntoView();
};
for(const button of $("presets").querySelectorAll("button")){
  button.onclick=()=>{active=button.dataset.group;$("sort").value=button.dataset.sort;render();};
}
for(const id of ["board","route","industry","sort"]) $(id).onchange=()=>render();
$("query").oninput=()=>render();
$("reset").onclick=()=>{for(const k of ["board","route","industry","query"])$(k).value="";$("sort").value="value";active="全部";tab=0;series="市值";render();};
function evidence(r){
  const sort=$("sort").value, weak=relative(r,0), checks=priceChecks(r);
  if(en){
    const status=checks==null?"Price tests pending":checks+" / 3 price tests passed";
    const summary=r.quality?"Quality passed · "+status:"Quality screen failed or not applicable · "+t(r.group);
    const gap=weak==null?"No comparable same-day valuation.":"Bear case "+amount(r.values[0],r)+
      (weak===0?" equals market cap.":", "+pct(Math.abs(weak))+(weak<0?" below":" above")+" market cap.");
    const draw=r.drawdown!=null && r.drawdown>-1 && r.cap?
      '<p>Three-year weekly peak ≈ '+amount(r.cap/(1+r.drawdown),r)+'. Current cap '+amount(r.cap,r)+'. Drawdown '+pct(r.drawdown)+'. Monthly observations may miss the weekly peak.</p>':"";
    return '<div class="evidence"><details><summary>#'+(matches.indexOf(r)+1)+' · '+summary+'</summary><p>'+sortHelp[sort][1]+'</p>'+
      '<p>Quality considers five years of profits, free cash flow, capital returns and recent risks. Quality &amp; drawdown also requires a fall of at least 25% from the three-year weekly peak. A valuation gap compares estimated value with current market cap.</p>'+
      '<p>Each price test checks whether the bear case, zero-growth estimate or value at a discount rate 1 percentage point higher exceeds market cap.</p></details>'+
      (r.quality?'<p class="'+(weak<0?"caution":"")+'">'+gap+(checks!==3?" The full set of tests has not passed.":" Verify competitive advantages and margin of safety.")+'</p>':"")+draw+'</div>';
  }
  const status=checks==null?"三项价格检验待核":"价格检验通过 "+checks+" / 3";
  const summary=r.quality?"质量初筛通过 · "+status:"质量初筛未通过或不适用 · "+r.group;
  const gap=weak==null?"缺少同日可比估值。":"偏弱估值 "+fmt(r.values[0])+" "+unit(r)+"，"+(weak===0?"与市值相同":(weak<0?"低于":"高于")+"市值 "+pct(Math.abs(weak)))+"。";
  const draw=r.drawdown!=null && r.drawdown>-1 && r.cap?
    '<p>近三年周度最高市值约 '+fmt(r.cap/(1+r.drawdown))+' '+unit(r)+'，当前 '+fmt(r.cap)+' '+unit(r)+'，回撤 '+pct(r.drawdown)+'。图表每月只取最后一个观察，可能错过周度高点。</p>':"";
  return '<div class="evidence"><details><summary>列表第 '+(matches.indexOf(r)+1)+' 位 · '+summary+'</summary>'+
    '<p>'+sortHelp[sort][1]+'</p>'+
    '<p>质量初筛检查近五年盈利、自由现金流、资本回报和近期风险。「质量与回撤」另要求市值从近三年周度高点回落至少 25%。回撤衡量历史跌幅，估值差衡量模型估值与当前市值的距离。</p>'+
    '<p>三项价格检验分别检查偏弱估值、零增长估值和折现率上调 1 个百分点后的估值能否高于市值。</p>'+
    '</details>'+(r.quality?'<p class="'+(weak<0?"caution":"")+'">'+gap+(checks!==3?"尚未通过全部价格检验。":"仍需核实竞争优势与安全边际。")+'</p>':"")+draw+'</div>';
}
function detail(){
  const r=selected;
  if(!r){
    $("detail").innerHTML='<div class="empty"><h3>'+lang("本组暂无结果","No matches in this group")+'</h3><p>'+t(active==="价格复核"?"尚无企业同时通过质量和三项价格对照。可以先看「质量与回撤」，逐家核查分歧。":"试试其他分组或重置筛选。")+'</p></div>';return;
  }
  const capLabel=r.cap!=null?"当前市值（收盘）":r.screenCap!=null?"筛选参考市值":"当前市值待核";
  const tags=r.routes.concat(r.group, r.quality && r.trough ? ["经营承压"] : [], groups["低于基准"](r)?["低于基准"]:[]).map(v=>'<span class="tag">'+t(v)+'</span>').join("")+r.checks.map(v=>'<span class="tag warn">'+t(v)+'</span>').join("");
  $("detail").innerHTML='<div class="spread head"><div><small>'+esc(r.code)+'　'+esc(t(r.board))+' · '+esc(t(r.industry))+'</small><h2>'+esc(r.name)+'</h2><div class="tags">'+tags+'</div></div><div class="price"><small>'+t(capLabel)+' · '+unit(r)+'</small><strong>'+money(r.cap??r.screenCap)+'</strong><small>'+r.date+'</small></div></div>'+
    (r.cap==null?'<p class="tag warn">'+esc(t(r.capNote||"市值待核"))+lang("，不计算估值差和回撤。",". Valuation gaps and drawdowns are unavailable.")+'</p>' :'')+
    evidence(r)+
    '<div class="tabs">'+["企业质量","估值检验","财务与原文"].map((title,i)=>'<button data-tab="'+i+'" aria-selected="'+(tab===i)+'">'+t(title)+'</button>').join("")+'</div><section id="body"></section>'+
    '<p class="bottom">'+lang("合并报表","Consolidated")+' · '+esc(r.period || t("报告期待核"))+lang("　披露 "," · Filed ")+link(r.source)+(r.asof?lang("　财务截止 "," · Data through ")+esc(r.asof):'')+(r.listed?lang("　上市 "," · Listed ")+esc(r.listed):'')+'</p>';
  $("detail").querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=+b.dataset.tab;detail();});
  if(tab===1){valuation(r);return;}
  if(tab===2){financials(r);return;}
  const note=r.quality?(r.pullback?(r.trough?"市值回落与利润率承压同时出现。先核实客户、份额与单价能否恢复。":"市值已明显回落，利润率尚未触及承压线。核查市场担心的是未来竞争还是短期消息。"):r.trough?"利润率已承压，市值未触及回撤线或缺少可比记录。重点核实成本、单价和市场份额。":"历史经营质量通过初筛。先检查再投资机会和管理层资本配置。"):r.group==="轻资产观察"?"现金持续为正且资本支出较轻。投入资本口径待核，需查预收、续费和研发投入。":r.group==="先查风险"?"历史质量有线索，但当前风险项未过关。先核实上方标记的风险。":"先厘清盈利模式及约束条件。缺失数据不会按零处理。";
  $("body").innerHTML=metrics(r.usd?[[lang("TTM 收入","TTM revenue ($bn)"),money(r.sales)],["经营利润率",pct(r.margin)],[lang("TTM 自由现金流","TTM FCF ($bn)"),money(r.fcf)],[lang("TTM 资本开支","TTM capex ($bn)"),money(r.capex)]]:
    [["五年 ROIC 中位数",pct(r.median_roic)],["正自由现金流年数",r.positive==null?"—":r.positive+" / 5"],["三年现金转化",pct(r.conversion)],["利润率较五年中位",points(r.margin_gap)]])+
    '<div class="plot"><div class="spread"><h3 id="chartTitle"></h3><select id="series" aria-label="'+t("图表指标")+'"></select></div><div id="chart"></div></div>'+
    '<div class="guide"><h3>'+lang("低谷还是长期变化？","Temporary pressure or lasting change?")+'</h3><p>'+t(note)+'</p></div>'+
    r.routes.map(k=>'<div class="copy"><b>'+t(k)+'　</b>'+t(methods[k][0])+'<br><b>'+lang("反证","What would change the view")+'　</b>'+t(methods[k][1])+'</div>').join("");
  const items=["营业收入","经营利润率","自由现金流","经营 ROIC"];if(r.monthly.length>1)items.unshift("市值");
  $("series").replaceChildren(...items.map(k=>new Option(t(k),k)));
  $("series").value=items.includes(series)?series:items[0];
  $("series").onchange=()=>{series=$("series").value;chart(r);};chart(r);
}
function chart(r){
  const k=$("series").value, idx=["","营业收入","经营利润率","自由现金流","经营 ROIC"].indexOf(k);
  const data=k==="市值"?r.monthly:r.history.slice().reverse().map(a=>[a[0],a[idx]]);
  const show=[2,4].includes(idx)?pct:money;
  const vals=data.map(a=>a[1]).filter(Number.isFinite);
  $("chartTitle").textContent=(k==="市值"?lang("每月最后观测 · ","Monthly · "):lang("近五财年 · ","5 fiscal years · "))+t(k)+" / "+(show===pct?"%":unit(r));
  if(vals.length<2){$("chart").innerHTML='<p class="empty">'+lang("可用观察不足","Insufficient history")+'</p>';return;}
  const lo=Math.min(...vals),hi=Math.max(...vals);
  const x=i=>i*590/(data.length-1)+5,y=v=>hi===lo?72:133-120*(v-lo)/(hi-lo);
  let path="",dots="";
  data.forEach(([dt,v],i)=>{if(v==null)return;
    path+=(i && data[i-1][1]!=null?"L":"M")+x(i)+","+y(v);
    dots+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(i===data.length-1?4:2.7)+'"><title>'+dt+' · '+show(v)+'</title></circle>';
  });
  $("chart").innerHTML='<svg viewBox="0 0 600 145" preserveAspectRatio="none" role="img" aria-label="'+t(k)+lang("走势"," trend")+'"><path d="M5 13H595 M5 73H595 M5 133H595" stroke="#dce4df" stroke-dasharray="4 4"/><path d="'+path+'" stroke="#17674f" stroke-width="2.6" vector-effect="non-scaling-stroke" fill="none"/><g fill="#17674f">'+dots+'</g></svg><div class="spread"><span>'+data[0][0].slice(0,7)+' · '+show(data[0][1])+'</span><span>'+(k==='市值'?lang('月度高点 ','Monthly high '):lang('高 ','High '))+show(hi)+'</span><span>'+data.at(-1)[0].slice(0,7)+' · '+show(data.at(-1)[1])+'</span></div>';
}
function valuation(r){
  const [low,base,high]=r.values;
  if(base==null){$("body").innerHTML='<div class="guide"><h3>'+t("暂不估值")+'</h3>'+esc(t(r.pending))+'</div>'+r.routes.map(k=>'<p class="copy">'+t(methods[k][0])+'</p>').join("");return;}
  const delta=v=>r.cap && v!=null?pct(v/r.cap-1):"—";
  const tests=[["偏弱",low],["基准",base],["偏强",high],["零增长对照",r.power],["折现率上调 1 个百分点",r.stress],["稳定 ROIC 回落或升至 WACC",r.competition]];
  $("body").innerHTML='<p class="muted">'+esc(t(({dcf:"DCF",residual_income:"剩余收益",rnpv:"风险调整净现值"})[r.method]||r.method))+lang(" 情景草稿 · "," scenarios · ")+r.modelDate+lang(" · 归母股权价值 · "," · Equity attributable to parent · ")+unit(r)+'</p>'+
    table(["对照项目",lang("金额（"+unit(r)+"）","Value ("+unit(r)+")"),"相对市值"],[[t(r.cap==null?"筛选参考市值":"当前市值"),money(r.cap??r.screenCap),t(r.cap==null?"不可比":"比较基准")],...tests.map(([k,v])=>[t(k),money(v),delta(v)])])+
    metrics([["基准 WACC",pct(r.wacc)],["终值占比",pct(r.terminal)],["隐含 EBIT 利润率",pct(r.modelDate===r.date?r.implied:null)],["融资缺口",money(r.gap)]])+
    '<p class="copy">'+(r.modelDate!==r.date?lang("模型日和市值日不同，需先更新假设。","Dates differ. Update model assumptions before comparing. "):"")+
    lang("相对市值为估值除以可比市值减一。隐含利润率固定显式现金流和稳定首年收入。","Gap equals valuation divided by comparable market cap minus one. Implied margins hold projected cash flows and first-year terminal revenue fixed.")+
    (r.funding?lang("估计为融资前价值，需另核实稀释。"," This pre-financing estimate requires a dilution check."):"")+(low===0?lang("偏弱情景没有正下沿。"," The bear case has no positive floor."):"")+'</p>'+
    (r.power!=null?'<div class="guide"><h3>'+lang("如果收入停止增长","What if revenue stops growing?")+'</h3><p>'+
      lang("用当前滚动收入和五年经营利润率中位数 "+pct(r.normal_margin)+"，假定维护开支等于折旧摊销、营运资金不变，按基准 WACC 折现并沿用权益调整。该对照不代表清算价值。",
        "This scenario uses trailing revenue and a five-year median operating margin of "+pct(r.normal_margin)+". Maintenance capex equals depreciation and amortization. Working capital is flat. The model retains base WACC and equity adjustments. This does not estimate liquidation value.")+
      '</p><div class="field"><label for="discount">'+t("市值压力测试")+'</label><input type="range" id="discount" min="-50" max="50" value="0" step="5"><output id="test"></output></div><p id="whatif"></p></div>':'');
  if($("discount")){
    const update=()=>{
      const move=Number($("discount").value), cap=r.cap*(1+move/100);
      $("test").textContent=move+"%";
      $("whatif").textContent=r.cap?lang("假设市值 ","At a market cap of ")+amount(cap,r)+lang("，零增长价值相对该市值为 ",", the zero-growth gap is ")+pct(r.power/cap-1)+lang("。","."):lang("市值不可比，暂不计算差额。","No comparable market cap is available.");
    };
    $("discount").disabled=!r.cap;$("discount").oninput=update;update();
  }
}
function financials(r){
  $("body").innerHTML='<h3>'+lang("滚动十二个月 · ","Trailing twelve months · ")+unit(r)+'</h3>'+metrics([["营业收入",money(r.sales)],["收入同比",pct(r.growth)],["经营利润率",pct(r.margin)],["自由现金流",money(r.fcf)]])+
    metrics([["经营现金流",money(r.cfo)],["现金资本开支",money(r.capex)],["期末有息债务估计",money(r.debt)],["债务 / 经营现金流",r.debt_cfo==null?"—":fmt(r.debt_cfo)+"×"]])+
    table(["财年","收入","经营利润率","自由现金流","ROIC","披露日"],r.history.map(a=>[a[0].slice(0,4),money(a[1]),pct(a[2]),money(a[3]),pct(a[4]),link(a[5])]))+
    '<p class="copy">'+lang("原文定位到合并利润表、现金流量表、资产负债表与补充资料。自由现金流为观察值，经营 ROIC 为估算值。缺失、待核实或不适用的数值以 — 标记。","See the consolidated income statement, cash flow statement, balance sheet and supplementary disclosures. Free cash flow is observed and operating ROIC is estimated. A dash means missing, unverified or inapplicable.")+'</p>';
}
let initialLanguage="zh-CN";
try{initialLanguage=localStorage.getItem(storageKey)||initialLanguage;}catch{}
setLanguage(initialLanguage);
