// symbols.js

const KotoSymbols = [
  {
    id: "text-box",
    name: "自由テキスト",
    type: "text",
    defaultContent: "テキスト",
    resizable: false,
    previewHtml: '<div style="font-size: 10px; writing-mode: vertical-rl;">文字</div>'
  },
  {
    id: "maru",
    name: "丸 (〇)",
    type: "shape",
    render: () => '<svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" style="overflow: visible; position: absolute; left: 0; top: 0;"><ellipse cx="50" cy="50" rx="48" ry="48" fill="none" stroke="#000" stroke-width="4"/></svg>',
    resizableXY: true,
    defaultWidth: 22,
    defaultHeight: 22,
    previewHtml: '<svg width="20" height="20" viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="45" ry="45" fill="none" stroke="#000" stroke-width="8"/></svg>'
  },
  {
    id: "naka-maru",
    name: "中黒丸 (◉)",
    type: "shape-fixed",
    render: () => '<div style="font-size: 22px; line-height: 1;">◉</div>',
    previewHtml: '<div style="font-size: 16px;">◉</div>'
  },
  {
    id: "repeat",
    name: "繰り返し (く)",
    type: "shape",
    // 「く」をSVGで描画し、縦に画像として引き伸ばせるようにする
    render: () => '<svg width="20" height="100%" preserveAspectRatio="none" viewBox="0 0 20 100" style="overflow: visible; position: absolute; left: -10px;"><path d="M 18 5 Q 12 25 2 50 Q 12 75 18 95" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    resizable: true,
    previewHtml: '<svg width="20" height="20" viewBox="0 0 20 100" preserveAspectRatio="none"><path d="M 18 5 Q 12 25 2 50 Q 12 75 18 95" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },

  {
    id: "yoin",
    name: "余韻 (直線)",
    type: "shape",
    render: () => '<div style="border-left: 1px solid #000; height: 100%;"></div>',
    resizable: true,
    previewHtml: '<div style="border-left: 1px solid #000; height: 20px;"></div>'
  },
  {
    id: "numbered-line",
    name: "数字付き直線",
    type: "shape-with-text",
    render: () => '<div style="position: relative; height: 100%; border-left: 1px solid #000; width: 0;"><input type="text" value="1" class="symbol-input" style="position: absolute; top: -20px; left: -10px; width: 20px; text-align: center; border: none; background: transparent; font-family: inherit; font-size: 16px; outline: none;"></div>',
    resizable: true,
    previewHtml: '<div style="border-left: 1px solid #000; height: 15px; position: relative; margin-top:10px; width: 0; margin-left: 10px;"><span style="position: absolute; top: -12px; left: -4px; font-size:10px;">1</span></div>'
  },
  {
    id: "wavy-line",
    name: "波線",
    type: "shape",
    render: () => `<svg width="10" height="100%" style="overflow:visible;">
      <defs>
        <pattern id="wavy" x="0" y="0" width="10" height="20" patternUnits="userSpaceOnUse">
          <path d="M 5 0 Q 10 5 5 10 T 5 20" fill="none" stroke="#000" stroke-width="1.5"/>
        </pattern>
      </defs>
      <rect x="0" y="0" width="10" height="100%" fill="url(#wavy)"/>
    </svg>`,
    resizable: true,
    previewHtml: `<svg width="10" height="20"><path d="M 5 0 Q 10 5 5 10 T 5 20" fill="none" stroke="#000" stroke-width="1"/></svg>`
  }
];
