/**
 * 复制到剪贴板，并在指定秒数后清空，避免密码长期停留在系统剪贴板历史里。
 */
export async function copyWithClear(text: string, seconds = 30): Promise<void> {
  if (!navigator.clipboard) throw new Error('当前浏览器不支持剪贴板写入')
  await navigator.clipboard.writeText(text)
  if (seconds <= 0) return
  window.setTimeout(async () => {
    try {
      await navigator.clipboard.writeText('')
    } catch {
      /* 页面失焦时浏览器会拒绝，忽略即可 */
    }
  }, seconds * 1000)
}
