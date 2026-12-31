import * as THREE from "three";

export type ChatSnippet = {
  platform: "wa" | "tg";
  sender: string;
  time: string;
  text: string;
  isVoice?: boolean;
};

export const CHAT_SNIPPETS: ChatSnippet[] = [
  {
    platform: "wa",
    sender: "Aarav · Co-founder",
    time: "11:42 AM",
    text: "Send updated seed deck to Riya before Fri 3pm.",
  },
  {
    platform: "tg",
    sender: "CS-401 Group",
    time: "1:05 PM",
    text: "Prof moved ML report + ablation tables to Thu 11:59.",
  },
  {
    platform: "wa",
    sender: "Priya · Client",
    time: "2:18 PM",
    text: "Voice Note · Revised GST invoice needed today",
    isVoice: true,
  },
  {
    platform: "tg",
    sender: "Founder Chat",
    time: "3:30 PM",
    text: "FYI Riya prefers 2-min Loom demos over live calls.",
  },
  {
    platform: "tg",
    sender: "Startup Club",
    time: "4:12 PM",
    text: "Confirm Demo Day venue booking by Mon 10am.",
  },
  {
    platform: "wa",
    sender: "Supplier DM",
    time: "5:04 PM",
    text: "Approved the 500 unit quote — ship by Wednesday?",
  },
  {
    platform: "tg",
    sender: "Design Sync",
    time: "6:20 PM",
    text: "Can we lock the landing page copy before launch?",
  },
  {
    platform: "wa",
    sender: "Rohan · Ops",
    time: "7:45 PM",
    text: "Voice Note · Follow up with vendor on Friday",
    isVoice: true,
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
) {
  const words = text.split(" ");
  let line = "";
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      lineCount++;
      if (lineCount >= maxLines) {
        ctx.fillText(line.trim() + "…", x, y + (lineCount - 1) * lineHeight);
        return;
      }
      ctx.fillText(line.trim(), x, y + (lineCount - 1) * lineHeight);
      line = words[i];
    } else {
      line = testLine;
    }
  }
  if (line && lineCount < maxLines) {
    ctx.fillText(line.trim(), x, y + lineCount * lineHeight);
  }
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createChatCardTexture(data: ChatSnippet): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // 1. Dark surface rounded card
  ctx.clearRect(0, 0, 512, 256);
  drawRoundedRect(ctx, 4, 4, 504, 248, 24);
  ctx.fillStyle = "#12141B";
  ctx.fill();

  // 2. Crisp 2px inner border
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.stroke();

  // 3. Top Header Row (y = 48)
  const dotColor = data.platform === "tg" ? "#229ED9" : "#25D366";
  ctx.beginPath();
  ctx.arc(36, 48, 6, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  ctx.fill();

  ctx.font = "600 20px Inter, system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#F4F4F5";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(data.sender, 54, 48);

  ctx.font = "500 16px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#71717A";
  ctx.textAlign = "right";
  ctx.fillText(data.time, 480, 48);

  // Subtle divider
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, 74);
  ctx.lineTo(484, 74);
  ctx.stroke();

  // 4. Message Body (y = 95 to 210)
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  if (data.isVoice) {
    // Emerald play triangle
    ctx.fillStyle = "#10B981";
    ctx.beginPath();
    ctx.moveTo(34, 102);
    ctx.lineTo(34, 134);
    ctx.lineTo(60, 118);
    ctx.closePath();
    ctx.fill();

    // 14 waveform bars
    const heights = [14, 28, 18, 36, 44, 24, 34, 46, 20, 32, 40, 22, 30, 16];
    heights.forEach((h, idx) => {
      const bx = 76 + idx * 18;
      const by = 118 - h / 2;
      drawRoundedRect(ctx, bx, by, 8, h, 4);
      ctx.fillStyle = idx < 9 ? "#10B981" : "rgba(255, 255, 255, 0.25)";
      ctx.fill();
    });

    // Duration label
    ctx.font = "600 18px 'JetBrains Mono', ui-monospace, monospace";
    ctx.fillStyle = "#A1A1AA";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.fillText("1:42", 480, 118);

    // Transcript preview line below waveform
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "500 20px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#D4D4D8";
    drawWrappedText(ctx, data.text, 32, 162, 448, 28, 2);
  } else {
    ctx.font = "500 22px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#D4D4D8";
    drawWrappedText(ctx, data.text, 32, 98, 448, 32, 3);
  }

  return finalizeTexture(canvas);
}

function drawObsidianFaceBase(
  ctx: CanvasRenderingContext2D,
  borderColor: string
) {
  ctx.fillStyle = "#0D0F14";
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle 32px grid lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
  ctx.lineWidth = 1;
  for (let p = 32; p < 1024; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(1024, p);
    ctx.stroke();
  }

  // Crisp 4px inner border
  drawRoundedRect(ctx, 20, 20, 984, 984, 28);
  ctx.lineWidth = 4;
  ctx.strokeStyle = borderColor;
  ctx.stroke();
}

export function createTasksFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  drawObsidianFaceBase(ctx, "rgba(16, 185, 129, 0.38)");

  // Top Pill Badge
  drawRoundedRect(ctx, 64, 68, 440, 68, 34);
  ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(104, 102, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#10B981";
  ctx.fill();

  ctx.font = "700 30px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#F4F4F5";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("MANAGEABLE TASKS", 132, 103);

  const tasks = [
    {
      done: false,
      title: "Send updated seed deck to Riya",
      badge: "FRI 3PM",
      badgeBg: "rgba(245, 158, 11, 0.16)",
      badgeBorder: "rgba(245, 158, 11, 0.45)",
      badgeText: "#FBBF24",
    },
    {
      done: false,
      title: "CS-401 ML Report + ablation tables",
      badge: "THU 11:59",
      badgeBg: "rgba(244, 63, 94, 0.16)",
      badgeBorder: "rgba(244, 63, 94, 0.45)",
      badgeText: "#FB7185",
    },
    {
      done: true,
      title: "Record 2-min Loom demo",
      badge: "DONE",
      badgeBg: "rgba(16, 185, 129, 0.16)",
      badgeBorder: "rgba(16, 185, 129, 0.45)",
      badgeText: "#34D399",
    },
  ];

  tasks.forEach((task, i) => {
    const y = 196 + i * 218;
    drawRoundedRect(ctx, 64, y, 896, 184, 24);
    ctx.fillStyle = "#151821";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.stroke();

    // Checkbox
    drawRoundedRect(ctx, 102, y + 68, 44, 44, 10);
    if (task.done) {
      ctx.fillStyle = "#10B981";
      ctx.fill();
      ctx.strokeStyle = "#070708";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(113, y + 90);
      ctx.lineTo(122, y + 100);
      ctx.lineTo(137, y + 81);
      ctx.stroke();
    } else {
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.stroke();
    }

    // Title
    ctx.font = "600 32px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = task.done ? "#71717A" : "#F4F4F5";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(task.title, 174, y + 90);

    if (task.done) {
      const w = ctx.measureText(task.title).width;
      ctx.strokeStyle = "#71717A";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(174, y + 90);
      ctx.lineTo(174 + w, y + 90);
      ctx.stroke();
    }

    // Right badge
    ctx.font = "700 22px 'JetBrains Mono', ui-monospace, monospace";
    const bw = Math.max(136, ctx.measureText(task.badge).width + 40);
    const bx = 924 - bw;
    drawRoundedRect(ctx, bx, y + 66, bw, 48, 12);
    ctx.fillStyle = task.badgeBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = task.badgeBorder;
    ctx.stroke();

    ctx.fillStyle = task.badgeText;
    ctx.textAlign = "center";
    ctx.fillText(task.badge, bx + bw / 2, y + 91);
  });

  // Footer strip
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "600 22px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#71717A";
  ctx.fillText("EXTRACTED FROM 24 CHATS · 94.2% CONFIDENCE", 64, 932);

  return finalizeTexture(canvas);
}

export function createMemoryFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  drawObsidianFaceBase(ctx, "rgba(99, 102, 241, 0.42)");

  // Top Pill Badge
  drawRoundedRect(ctx, 64, 68, 440, 68, 34);
  ctx.fillStyle = "rgba(129, 140, 248, 0.14)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(129, 140, 248, 0.45)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(104, 102, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#818CF8";
  ctx.fill();

  ctx.font = "700 30px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#F4F4F5";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("RETRIEVED MEMORY", 132, 103);

  const rows = [
    {
      entity: "RIYA",
      fact: "Prefers 2-min Loom demos over live calls",
    },
    {
      entity: "PRIYA",
      fact: "Needs revised GST invoice today",
    },
    {
      entity: "CS-401",
      fact: "Submission deadline moved to Thursday",
    },
  ];

  rows.forEach((row, i) => {
    const y = 196 + i * 218;
    drawRoundedRect(ctx, 64, y, 896, 184, 24);
    ctx.fillStyle = "#151821";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.stroke();

    // Entity Tag
    ctx.font = "700 24px 'JetBrains Mono', ui-monospace, monospace";
    const ew = Math.max(128, ctx.measureText(row.entity).width + 40);
    drawRoundedRect(ctx, 102, y + 36, ew, 44, 10);
    ctx.fillStyle = "rgba(129, 140, 248, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(129, 140, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#A5B4FC";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(row.entity, 102 + ew / 2, y + 58);

    // Arrow
    ctx.fillStyle = "#71717A";
    ctx.textAlign = "left";
    ctx.fillText("→", 102 + ew + 18, y + 58);

    // Fact text
    ctx.font = "600 30px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#F4F4F5";
    ctx.textBaseline = "top";
    drawWrappedText(ctx, row.fact, 102, y + 106, 820, 38, 2);
  });

  // Footer strip
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "600 22px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#71717A";
  ctx.fillText("INDEXED LOCALLY · ZERO SERVER HISTORY", 64, 932);

  return finalizeTexture(canvas);
}

export function createVaultTopTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0A0C10";
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle border
  drawRoundedRect(ctx, 24, 24, 976, 976, 28);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(16, 185, 129, 0.32)";
  ctx.stroke();

  // Radial emerald aura behind lock
  const grad = ctx.createRadialGradient(512, 420, 20, 512, 420, 240);
  grad.addColorStop(0, "rgba(16, 185, 129, 0.28)");
  grad.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(200, 180, 624, 480);

  // Crisp lock icon
  ctx.strokeStyle = "#10B981";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 370, 58, Math.PI, 0);
  ctx.stroke();

  drawRoundedRect(ctx, 422, 370, 180, 148, 24);
  ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "#10B981";
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 444, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#10B981";
  ctx.fill();

  // Monospace labels
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 36px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#F4F4F5";
  ctx.fillText("LOCAL VAULT · AES-256-GCM", 512, 628);

  ctx.font = "600 30px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = "#10B981";
  ctx.fillText("0B SERVER STORAGE", 512, 702);

  return finalizeTexture(canvas);
}
