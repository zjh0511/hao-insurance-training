const copyStatus = document.querySelector('#copy-status')

for (const button of document.querySelectorAll('[data-keyword]')) {
  button.addEventListener('click', async () => {
    const keyword = button.dataset.keyword
    try {
      await navigator.clipboard.writeText(keyword)
      copyStatus.textContent = `已複製「${keyword}」，到官方 LINE 貼上即可傳送。`
    } catch {
      const keywordText = button.previousElementSibling
      const range = document.createRange()
      range.selectNodeContents(keywordText)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      copyStatus.textContent = `請手動複製已選取的「${keyword}」。`
    }
  })
}
