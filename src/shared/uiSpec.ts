// F268: a ```laki-ui block's JSON checked against the UI kit, beside uiBlock.ts, which the window has from the start
import { UI_MAX } from './uiBlock.ts'
import { isElement, UI, uiCheck, type UiElement } from './widgetUi.ts'

// an element, or { ui, data }; past UI_MAX, not JSON, an element the kit hasn't or a uiCheck error: undefined (the code)
export function specOf(json: string): { ui: UiElement; data: Record<string, unknown> } | undefined {
  if (json.length > UI_MAX) return undefined
  try {
    const j = JSON.parse(json)
    const ui = isElement(j) ? j : j && typeof j === 'object' && isElement(j.ui) ? j.ui : undefined
    return ui && Object.hasOwn(UI, ui.type) && !uiCheck(ui).some(x => x.level === 'error') ? { ui, data: isElement(j) ? {} : j.data && typeof j.data === 'object' ? j.data : {} } : undefined
  } catch {
    return undefined
  }
}
