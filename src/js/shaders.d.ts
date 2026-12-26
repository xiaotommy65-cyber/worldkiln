/* 著色器：內容是文字，裡面的 ${名字} 會自動接上 glsl.ts（畫質 GFX 接 core.ts） */
declare module '*.frag' {
  const text: string;
  export default text;
}
declare module '*.vert' {
  const text: string;
  export default text;
}
declare module '*.glsl' {
  const text: string;
  export default text;
}
/* 圖片：內容是組裝後的網址 */
declare module '*.webp' {
  const url: string;
  export default url;
}
