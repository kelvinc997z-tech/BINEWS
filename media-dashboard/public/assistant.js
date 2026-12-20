(() => {
  const chat=byId('assistant-chat-form');
  const request=byId('assistant-request-form');
  const connection=byId('assistant-connection');
  const chatStatus=byId('assistant-chat-status');
  const requestStatus=byId('assistant-request-status');
  const feed=byId('assistant-messages');
  const backlog=byId('assistant-requests');
  const send=chat.querySelector('button');
  let generation=0;
  let asking=false;
  let reading=0;
  const roles={user:'Kamu',assistant:'Asisten',error:'Chat AI'};
  const states={received:'Diterima',in_progress:'Dikerjakan',completed:'Selesai'};

  function renderMessages(rows) {
    feed.replaceChildren(...(rows.length?rows.map(row=>{
      const item=element('li','', 'assistant-message '+(roles[row.role]?row.role:'assistant'));
      item.append(element('small',roles[row.role] ?? 'Pesan'),element('p',row.text));
      return item;
    }):[element('li','Belum ada percakapan.','empty-schedule')]));
    feed.scrollTop=feed.scrollHeight;
  }

  function requestRow(row) {
    const item=element('li','','assistant-request');
    item.append(element('strong',states[row.status] ?? row.status),element('small',formatDate.format(row.updated)+' WIB'),element('p',row.text));
    if (row.reply) item.append(element('small','Balasan'),element('p',row.reply));
    const edit=element('details');
    edit.append(element('summary','Perbarui status'));
    const form=element('form','','assistant-form');
    const option=element('select');
    option.setAttribute('aria-label','Status permintaan');
    for (const [value,label] of Object.entries(states)) option.add(new Option(label,value,value===row.status,value===row.status));
    const reply=element('textarea');
    reply.setAttribute('aria-label','Balasan permintaan');
    reply.placeholder='Catatan status atau balasan';
    reply.maxLength=3500;
    reply.required=true;
    reply.value=row.reply ?? '';
    const submit=element('button','Simpan status');
    submit.type='submit';
    form.append(option,reply,submit);
    edit.append(form);
    item.append(edit);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const session=generation;
      submit.disabled=true;
      try {
        await api('assistant/requests/'+row.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:option.value,reply:reply.value})});
        if (session!==generation) return;
        requestStatus.textContent='Status permintaan diperbarui.';
        await window.loadDashboardAssistant();
      } catch (error) {
        if (session!==generation) return;
        if (error.status===401) showLogin();
        else requestStatus.textContent=error.message;
      } finally {submit.disabled=false;}
    });
    return item;
  }

  window.clearDashboardAssistant=()=>{
    generation++;
    asking=false;
    reading++;
    chat.reset();
    request.reset();
    send.disabled=true;
    feed.replaceChildren();
    backlog.replaceChildren();
    chatStatus.textContent='';
    requestStatus.textContent='';
    connection.textContent='Memeriksa koneksi…';
  };

  window.loadDashboardAssistant=async()=>{
    const session=generation;
    const fetchVersion=++reading;
    try {
      const data=await api('assistant');
      if (session!==generation || fetchVersion!==reading) return;
      connection.textContent=data.enabled?'Terhubung · menggunakan snapshot dashboard':'Chat AI belum terhubung';
      if (!asking) renderMessages(data.messages);
      send.disabled=!data.enabled||asking;
      backlog.replaceChildren(...(data.items.length?data.items.map(requestRow):[element('li','Belum ada permintaan.','empty-schedule')]));
    } catch (error) {
      if (session!==generation || fetchVersion!==reading) return;
      if (error.status===401) showLogin();
      else connection.textContent=error.message;
    }
  };

  chat.addEventListener('submit',async event=>{
    event.preventDefault();
    const message=chat.elements.text.value.trim();
    if (!message || asking) return;
    const session=generation;
    asking=true;
    send.disabled=true;
    chatStatus.textContent='Menunggu jawaban…';
    try {
      const data=await api('assistant/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:message})});
      if (session!==generation) return;
      renderMessages(data.messages);
      chat.reset();
      chatStatus.textContent='';
    } catch (error) {
      if (session!==generation) return;
      if (error.status===401) showLogin();
      else chatStatus.textContent=error.message;
    } finally {
      if (session===generation) { asking=false;send.disabled=false; }
    }
  });

  request.addEventListener('submit',async event=>{
    event.preventDefault();
    const message=request.elements.text.value.trim();
    const button=request.querySelector('button');
    if (!message || button.disabled) return;
    const session=generation;
    button.disabled=true;
    requestStatus.textContent='';
    try {
      const {item}=await api('assistant/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:message})});
      if (session!==generation) return;
      request.reset();
      requestStatus.textContent='Permintaan tersimpan.';
      backlog.querySelector('.empty-schedule')?.remove();
      backlog.prepend(requestRow(item));
      await window.loadDashboardAssistant();
    } catch (error) {
      if (session!==generation) return;
      if (error.status===401) showLogin();
      else requestStatus.textContent=error.message;
    } finally {button.disabled=false;}
  });

  byId('reload-assistant').addEventListener('click',window.loadDashboardAssistant);
  if (!byId('dashboard').hidden && location.hash==='#asisten') window.loadDashboardAssistant();
})();
