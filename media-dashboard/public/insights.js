(() => {
  const number = new Intl.NumberFormat('id-ID');
  const dayLabel = new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',timeZone:'Asia/Jakarta'});
  const time = new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Jakarta'});
  const weekdays = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
  const wib = stamp => new Date(stamp+7*3600000);
  const monthLabel = new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});
  const thisMonth = () => {
    const now=wib(Date.now());
    return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
  };
  let month=thisMonth();
  let jobs=[];
  let history=[];
  const views = entry => entry.posts.some(post=>post.views===null) ? null : entry.posts.reduce((sum,post)=>sum+post.views,0);

  function postList(id, posts, empty) {
    const list=byId(id);
    if (!posts.length) {list.replaceChildren(element('li',empty));return;}
    list.replaceChildren(...posts.map(post=>{
      const row=element('li','','insight-post');
      if (post.thumbnail) {
        const image=element('img');
        image.src=post.thumbnail; image.alt=''; image.loading='lazy';
        row.append(image);
      }
      const info=element('div');
      const title=element(post.permalink?'a':'strong',post.title||'Instagram Reel');
      if (post.permalink) {title.href=post.permalink;title.target='_blank';title.rel='noopener noreferrer';}
      info.append(title,element('small',post.views===null?'Tayangan belum tersedia':number.format(post.views)+' tayangan'));
      row.append(info);
      if (post.published && id !== 'top-posts') row.append(element('time',dayLabel.format(post.published)));
      return row;
    }));
  }
  function growth() {
    const metric=byId('growth-metric').value;
    const chart=byId('growth-chart');
    const last=wib(Date.now()).setUTCHours(0,0,0,0);
    const first=last-29*86400000;
    const points=history.slice().reverse().map(entry=>({
      at:entry.at, day:wib(entry.at).setUTCHours(0,0,0,0), value:metric==='views'?views(entry):entry.followers,
    })).filter(point=>point.value!==null&&point.day>=first&&point.day<=last);
    if (!points.length) {chart.replaceChildren(element('p','Snapshot metrik belum tersedia.','empty-schedule'));return;}
    const maximum=Math.max(1,...points.map(point=>point.value));
    const axis=element('div','','growth-axis');
    axis.append(element('small',dayLabel.format(first)),element('small',dayLabel.format(last)));
    chart.replaceChildren(...points.map(point=>{
      const bar=element('div','','growth-point');
      const day=point.day;
      bar.style.setProperty('--x',String(Math.min(100,(day-first)/(last-first)*100))+'%');
      bar.style.setProperty('--y',String(point.value/maximum*100)+'%');
      if (day>last-7*86400000) bar.classList.add('recent-point');
      bar.tabIndex=0;
      const label=dayLabel.format(point.at)+': '+number.format(point.value);
      bar.setAttribute('aria-label',label);
      bar.append(element('span',label,'growth-label'));
      return bar;
    }),axis);
  }
  const performanceFields=[
    ['views','Tayangan'],['reach','Jangkauan'],['total_interactions','Interaksi'],
    ['likes','Suka'],['comments','Komentar'],['saved','Simpan'],['shares','Bagikan'],
  ];
  const metricValue=(post,key)=>key==='views'?post.views:post.metrics?.[key];
  const valueLabel=value=>Number.isFinite(value)?number.format(Math.round(value)):'—';

  function renderPerformance(latest) {
    const posts=latest?.posts??[];
    byId('performance-sample').textContent=latest
      ? 'Snapshot '+dayLabel.format(latest.at)+' · '+posts.length+' Reel terbaru'
      : 'Menunggu snapshot Instagram Insights.';
    const fields=[['Pengikut',latest?.followers,''],...performanceFields.map(([key,label])=>{
      const values=posts.map(post=>metricValue(post,key)).filter(Number.isFinite);
      return [label,values.length?values.reduce((sum,value)=>sum+value,0):null,
        values.length?values.length+'/'+posts.length+' Reel dengan data':'Belum tersedia'];
    })];
    byId('performance-metrics').replaceChildren(...fields.map(([label,value,coverage])=>{
      const card=element('div');
      const amount=element('dd',valueLabel(value));
      if (coverage) amount.append(element('small',coverage));
      card.append(element('dt',label),amount);
      return card;
    }));
    const container=byId('performance-reels');
    if (!posts.length) {
      container.replaceChildren(element('p','Belum ada Reel terbit yang terbaca.','empty-schedule'));
      return;
    }
    const table=element('table');
    const headings=table.createTHead().insertRow();
    for(const label of ['Reel','Terbit (WIB)',...performanceFields.map(([,label])=>label)]) {
      const heading=element('th',label);
      heading.scope='col';
      headings.append(heading);
    }
    const body=table.createTBody();
    for(const post of posts) {
      const row=body.insertRow();
      const title=element(post.permalink?'a':'span',post.title);
      if(post.permalink) {title.href=post.permalink;title.target='_blank';title.rel='noopener noreferrer';}
      row.insertCell().append(title);
      row.insertCell().textContent=post.published?dayLabel.format(post.published)+' '+time.format(post.published):'—';
      for(const [key] of performanceFields) row.insertCell().textContent=valueLabel(metricValue(post,key));
    }
    container.replaceChildren(table);
  }

  function heatmap(posts) {
    const panel=byId('posting-heatmap');
    const slotStatus=byId('posting-slot');
    const rank=byId('posting-rank');
    const metric=byId('posting-metric').value;
    const cells=Array.from({length:56},()=>({count:0,measured:0,total:0}));
    for (const post of posts.filter(post=>post.published)) {
      const date=wib(post.published);
      const cell=cells[((date.getUTCDay()+6)%7)*8+Math.floor(date.getUTCHours()/3)];
      cell.count++;
      if (Number.isFinite(post.views)) {cell.measured++;cell.total+=post.views;}
    }
    const values=cells.map(({count,measured,total})=>metric==='count'?(count||null):
      measured?(metric==='total'?total:total/measured):null);
    const maximum=Math.max(1,...values.filter(value=>value!==null));
    const hour=value=>String(value).padStart(2,'0')+':00';
    const slotLabel=index=>weekdays[Math.floor(index/8)]+' '+hour(index%8*3)+'–'+hour((index%8+1)*3);
    const description=index=>{
      const {count,measured,total}=cells[index];
      if(!count) return 'Belum ada Reel';
      if(!measured) return count+' Reel · Tayangan belum tersedia';
      return count+' Reel · '+valueLabel(total)+' tayangan · '+valueLabel(total/measured)+' rata-rata ('+measured+' Reel terukur)';
    };
    const selectSlot=index=>{slotStatus.textContent=slotLabel(index)+' WIB · '+description(index);};
    const grid=element('div','','heat-grid');
    grid.append(element('span'));
    for(let start=0;start<24;start+=3) grid.append(element('small',hour(start)));
    weekdays.forEach((day,index)=>{
      grid.append(element('small',day));
      for(let slot=0;slot<8;slot++){
        const cellIndex=index*8+slot;
        const value=values[cellIndex];
        const square=element('button','','heat-cell');
        square.type='button';
        square.classList.toggle('unmeasured',value===null);
        if(value!==null) square.style.setProperty('--heat',String(.25+.65*value/maximum));
        square.title=slotLabel(cellIndex)+' WIB · '+description(cellIndex);
        square.setAttribute('aria-label',square.title);
        square.addEventListener('click',()=>selectSlot(cellIndex));
        grid.append(square);
      }
    });
    panel.replaceChildren(grid);
    const ranked=values.map((value,index)=>({value,index})).filter(row=>row.value!==null)
      .sort((a,b)=>b.value-a.value||cells[b.index].count-cells[a.index].count).slice(0,5);
    slotStatus.textContent='Pilih slot untuk melihat jumlah Reel dan tayangannya.';
    rank.replaceChildren(...(ranked.length?ranked.map(({index})=>{
      const row=element('li');
      row.append(element('strong',slotLabel(index)+' WIB'),element('small',description(index)));
      return row;
    }):[element('li','Data untuk metrik ini belum tersedia.')]));
  }
  function renderAudience(data) {
    const status=byId('audience-status');
    const breakdown=byId('audience-breakdown');
    const categories=[
      ['followers','Pengikut','#38d9f5'],
      ['non_followers','Bukan pengikut','#8d9dff'],
      ['unknown','Tidak diketahui','#6e747f'],
    ].filter(([key])=>Number.isSafeInteger(data?.counts?.[key])&&data.counts[key]>=0);
    const total=categories.reduce((sum,[key])=>sum+data.counts[key],0);
    breakdown.hidden=total===0;
    status.hidden=total>0;
    status.textContent=data?'Belum ada audiens terukur dalam periode ini.'
      :'Instagram Insights belum menyediakan rincian audiens untuk akun ini.';
    if (!total) return;
    const unit=data.metric==='views'?'tayangan':'akun dijangkau';
    const range=dayLabel.format(data.since)+'–'+dayLabel.format(data.until);
    byId('audience-period').textContent='Status pengikut · '+range;
    byId('audience-total').textContent=number.format(total);
    byId('audience-metric').textContent=unit;
    let cursor=0;
    const segments=[];
    const percent=new Intl.NumberFormat('id-ID',{style:'percent',maximumFractionDigits:1});
    const legend=categories.map(([key,label,color])=>{
      const value=data.counts[key];
      const next=cursor+value/total*100;
      if(value>0) segments.push(color+' '+cursor+'% '+next+'%');
      cursor=next;
      const line=element('li');
      const swatch=element('span','','audience-swatch');
      swatch.style.setProperty('--audience-color',color);
      swatch.setAttribute('aria-hidden','true');
      line.append(swatch,element('span',label),element('strong',percent.format(value/total)));
      return line;
    });
    byId('audience-donut').style.setProperty('--audience-stops',segments.join(','));
    byId('audience-legend').replaceChildren(...legend);
  }

  function renderQuota(quota) {
    const snapshot=quota?.snapshot;
    const status=byId('quota-status');
    const values=byId('quota-values');
    status.hidden=Boolean(snapshot&&!quota.unavailable);
    values.hidden=!snapshot;
    status.textContent=snapshot?'Data terakhir · pembaruan gagal'
      :quota?.unavailable?'Kuota belum dapat dibaca dari ElevenLabs.':'Menunggu data kuota.';
    if (!snapshot) return;
    const {used,limit,resetAt}=snapshot;
    byId('quota-left').textContent=number.format(Math.max(0,limit-used))+' kredit tersisa';
    byId('quota-usage').textContent=number.format(used)+' / '+number.format(limit)+' terpakai';
    const reset=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
    byId('quota-reset').textContent=resetAt?'Reset '+reset.format(resetAt)+' WIB':'Tanggal reset belum tersedia';
    const progress=byId('quota-progress');
    progress.hidden=limit<=0;
    if (limit>0) {
      progress.max=limit;
      progress.value=Math.min(used,limit);
    }
  }
  window.loadInstagramInsights=async ()=>{
    try {
      const data=await api('insights');
      history=data.history;
      renderQuota(data.quota);
      const latest=history[0];
      renderAudience(latest?.audience);
      byId('instagram-status').textContent=latest?'Snapshot '+dayLabel.format(latest.at):'Menunggu snapshot';
      byId('followers').textContent=latest?.followers!=null?number.format(latest.followers):'—';
      const total=latest?views(latest):null;
      byId('views').textContent=total!==null?number.format(total):'—';
      const posts=latest?.posts??[];
      const latestPost = posts.filter(post=>post.published>0).sort((a,b)=>b.published-a.published)[0];
      const latestCard = byId('attention-latest');
      latestCard.replaceChildren();
      if (latestPost) {
        const post = element(latestPost.permalink?'a':'strong',latestPost.title || 'Instagram Reel');
        if (latestPost.permalink) {
          post.href=latestPost.permalink;
          post.target='_blank';
          post.rel='noopener noreferrer';
        }
        latestCard.append(post,element('small',dayLabel.format(latestPost.published)+' '+time.format(latestPost.published)+' WIB'));
      } else {
        latestCard.textContent='Belum ada Reel terbit yang terbaca.';
      }
      postList('recent-posts',posts.slice(0,6),'Belum ada Reel terbit yang terbaca.');
      postList('top-posts',posts.filter(post=>post.views!==null).sort((a,b)=>b.views-a.views).slice(0,3),'Metrik tayangan belum tersedia.');
      growth();
      renderPerformance(latest);
      heatmap(posts);
    } catch {
      byId('instagram-status').textContent='Data gagal dimuat';
      byId('attention-latest').textContent='Data Instagram gagal dimuat.';
      const audienceStatus=byId('audience-status');
      audienceStatus.hidden=false;
      audienceStatus.textContent='Data audiens gagal dimuat.';
      const status=byId('quota-status');
      status.hidden=false;
      status.textContent='Kuota gagal dimuat.';
    }
  };
  function calendar() {
    const grid=byId('calendar-grid');
    byId('calendar-title').textContent=monthLabel.format(month)+' · WIB';
    grid.replaceChildren(...weekdays.map(day=>element('strong',day,'calendar-day-name')));
    const first=new Date(month);
    first.setUTCDate(1-(first.getUTCDay()+6)%7);
    const today=wib(Date.now()).toISOString().slice(0,10);
    const dailyJobs=new Map();
    for (const job of jobs.filter(job=>job.state!=='canceled').sort((a,b)=>a.schedule-b.schedule)) {
      const key=wib(job.schedule).toISOString().slice(0,10);
      if (!dailyJobs.has(key)) dailyJobs.set(key,[]);
      dailyJobs.get(key).push(job);
    }
    for(let index=0;index<42;index++){
      const day=new Date(first.getTime()+index*86400000);
      const key=day.toISOString().slice(0,10);
      const box=element('div','','calendar-day');
      if(day.getUTCMonth()!==month.getUTCMonth()) box.classList.add('outside-month');
      if(key===today) box.classList.add('calendar-today');
      box.append(element('span',String(day.getUTCDate()),'date-number'));
      const entries=dailyJobs.get(key) ?? [];
      for(const job of entries){
        const chip=element('button',time.format(job.schedule)+' '+job.title,'calendar-job');
        chip.type='button'; chip.dataset.state=job.state;
        chip.title=(labels[job.state]||job.state)+' · '+job.title;
        chip.setAttribute('aria-label',time.format(job.schedule)+' WIB · '+chip.title);
        chip.addEventListener('click',()=>byId('job-'+job.id)?.focus());
        box.append(chip);
      }
      grid.append(box);
    }
    const now=Date.now();
    const upcoming=jobs.filter(job=>job.schedule>=now&&job.schedule<now+7*86400000&&job.state!=='canceled');
    const approved=upcoming.filter(job=>job.state==='approved'||job.state==='publishing').length;
    byId('week-queue').replaceChildren(element('strong',number.format(approved),'week-count'),
      element('small','Disetujui untuk tayang · '+number.format(upcoming.length-approved)+' dalam produksi atau tinjauan'));
  }
  window.renderProductionCalendar=value=>{jobs=value;calendar();};
  byId('calendar-prev').addEventListener('click',()=>{month.setUTCMonth(month.getUTCMonth()-1);calendar();});
  byId('calendar-next').addEventListener('click',()=>{month.setUTCMonth(month.getUTCMonth()+1);calendar();});
  byId('calendar-today').addEventListener('click',()=>{month=thisMonth();calendar();});
  byId('posting-metric').addEventListener('change',()=>heatmap(history[0]?.posts??[]));
  byId('growth-metric').addEventListener('change',growth);
  byId('refresh-insights').addEventListener('click',window.loadInstagramInsights);
  calendar();
})();
