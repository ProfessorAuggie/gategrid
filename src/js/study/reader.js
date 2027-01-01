// One paper at a time. The PDF and worker live only while practising in this tab.
let localPaper
function closePaperReader() {
  localPaper?.task.destroy()
  localPaper = null
}

function showPaperReader(q,prepare=false) {
  const reader = $('#paperReader'), prompt = $('#paperPrompt'), notice = $('#paperNotice')
  const file = $('#paperFile'), button = $('#readPaper')
  const title = q.year+' '+q.set
  let version = 0
  const fail = message=>{
    if (!reader.isConnected) return
    reader.hidden = true
    version++
    prompt.hidden = false
    notice.textContent = message
  }
  const unavailable = 'Couldn’t load the reader. Check your connection or use the official PDF link.'
  async function display(pdf) {
    if (!reader.isConnected) return
    if (prepare) {
      notice.textContent = title+' is ready. The PDF will open with your exam.'
      button.innerHTML = icon('check')+' Paper loaded'
      return
    }
    prompt.hidden = true
    reader.hidden = false
    reader.innerHTML = `<div class="paperBar">
      <button class="tool" aria-label="Previous PDF page" id="pdfBefore">${icon('previous')}</button>
      <span id="pdfPage" role="status"></span>
      <button class="tool" aria-label="Next PDF page" id="pdfAfter">${icon('next')}</button>
      <button id="pdfSize">Zoom in</button><button class="tool" aria-label="Close PDF" id="pdfClose">${icon('close')}</button></div>
      <div class="paperCanvas" tabindex="0" aria-label="${title} question paper"></div>
      <div class="paperBar"><button id="pdfJump">Go to Q${q.number}</button>
        ${q.lastPage>q.page?'<button id="pdfContinue">Options C &amp; D '+icon('next')+'</button>':''}
        ${link(q.paper,'Official PDF')}</div>`
    const frame = $('.paperCanvas')
    const before = $('#pdfBefore'), after = $('#pdfAfter'), label = $('#pdfPage')
    let current
    async function draw(number) {
      const token = ++version
      current = number
      before.disabled = number===1
      after.disabled = number===pdf.numPages
      label.textContent = 'Page '+number+' / '+pdf.numPages
      try {
        const page = await pdf.getPage(number)
        if (!reader.isConnected || token!==version) return
        const canvas = document.createElement('canvas')
        const viewport = page.getViewport({scale:2.7})
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        canvas.setAttribute('aria-label',title+', page '+number)
        await page.render({canvas,viewport}).promise
        if (!reader.isConnected || token!==version) return
        frame.replaceChildren(canvas)
        frame.scrollTop = number===q.page ? canvas.clientHeight*Math.max(q.top-7,0)/100 : 0
        frame.scrollLeft = frame.classList.contains('enlarged') ? canvas.clientWidth*0.1 : (canvas.clientWidth-frame.clientWidth)/2
        page.cleanup()
      } catch {
        if (token===version) fail(unavailable)
      }
    }
    before.onclick = ()=>draw(current-1)
    after.onclick = ()=>draw(current+1)
    $('#pdfSize').onclick = e=>{
      const top = frame.scrollTop/frame.scrollHeight
      const large = frame.classList.toggle('enlarged')
      e.currentTarget.textContent = large?'Fit page':'Zoom in'
      frame.scrollTop = frame.scrollHeight*top
      frame.scrollLeft = large ? frame.scrollWidth*0.1 : (frame.scrollWidth-frame.clientWidth)/2
    }
    $('#pdfJump').onclick = ()=>draw(q.page)
    if ($('#pdfContinue')) $('#pdfContinue').onclick = ()=>draw(q.lastPage)
    $('#pdfClose').onclick = ()=>{
      closePaperReader()
      fail('')
      reader.replaceChildren()
      button.focus()
    }
    await draw(q.page)
  }

  button.onclick = ()=>file.click()
  file.onchange = async()=>{
    const source = file.files[0]
    file.value = ''
    if (!source) return
    const mismatch = 'Choose the original '+title+' question paper. Download it from the official PDF link above.'
    if (source.size>5000000) return fail(mismatch)
    button.disabled = true
    notice.textContent = 'Checking your copy…'
    try {
      const data = await source.arrayBuffer()
      const hash = await crypto.subtle.digest('SHA-256',data)
      const hex = Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
      if (hex!==paperIndex[q.code].digest) return fail(mismatch)
      notice.textContent = 'Opening paper…'
      const modulePath = '/reader/pdf.min.mjs'
      const library = await import(modulePath)
      if (!reader.isConnected) return
      library.GlobalWorkerOptions.workerSrc = '/reader/pdf.worker.min.mjs'
      closePaperReader()
      const task = library.getDocument({data,isEvalSupported:false,useWasm:false})
      localPaper = {code:q.code,task}
      await display(await task.promise)
    } catch {
      if (reader.isConnected) {
        closePaperReader()
        fail(unavailable)
      }
    } finally { button.disabled = false }
  }
  if (localPaper?.code===q.code) {
    localPaper.task.promise.then(display).catch(()=>fail(unavailable))
  }
}
