// 從表單事件取值，讓 template 不用寫型別轉換
export const getInputValue = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
export const isChecked = (event: Event) => (event.target as HTMLInputElement).checked;
export const getFiles = (event: Event) => (event.target as HTMLInputElement).files;

/** 把焦點移到第一個填錯的欄位，畫面會跟著捲過去 */
export const focusFirstInvalid = (root: ParentNode = document) => root.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
