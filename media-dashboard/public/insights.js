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
  function heatmap(posts) {
    const panel=byId('posting-heatmap');
    const samples=posts.filter(post=>post.views!==null&&post.published);
    if (!samples.length) {panel.replaceChildren(element('p','Belum ada Reel dengan data tayangan.','empty-schedule'));return;}
    const cells=Array.from({length:56},()=>[]);
    for (const post of samples) {
      const date=wib(post.published);
      cells[((date.getUTCDay()+6)%7)*8+Math.floor(date.getUTCHours()/3)].push(post.views);
    }
    const averages=cells.map(values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null);
    const maximum=Math.max(1,...averages.filter(value=>value!==null));
    const grid=element('div','','heat-grid');
    grid.append(element('span'));
    for(let hour=0;hour<24;hour+=3) grid.append(element('small',String(hour).padStart(2,'0')));
    weekdays.forEach((day,index)=>{
      grid.append(element('small',day));
      for(let slot=0;slot<8;slot++){
        const value=averages[index*8+slot];
        const square=element('span','','heat-cell');
        if(value!==null) square.style.setProperty('--heat',String(.25+.65*value/maximum));
        square.title=day+' '+String(slot*3).padStart(2,'0')+':00 WIB · '+(value===null?'Tidak ada sampel':number.format(Math.round(value))+' tayangan rata-rata');
        square.setAttribute('aria-label',square.title);
        grid.append(square);
      }
    });
    panel.replaceChildren(grid);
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
      postList('recent-posts',posts.slice(0,6),'Belum ada Reel terbit yang terbaca.');
      postList('top-posts',posts.filter(post=>post.views!==null).sort((a,b)=>b.views-a.views).slice(0,3),'Metrik tayangan belum tersedia.');
      growth();
      heatmap(posts);
    } catch {
      byId('instagram-status').textContent='Data gagal dimuat';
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
  byId('growth-metric').addEventListener('change',growth);
  byId('refresh-insights').addEventListener('click',window.loadInstagramInsights);
  calendar();
})();
