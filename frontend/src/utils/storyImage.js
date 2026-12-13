// Draws a finished story as a picture that can be posted anywhere

const WIDTH = 1080;
const MIN_HEIGHT = 1080;
const MARGIN = 90;
const TITLE_FONT = "'Fredericka the Great', cursive";
const BODY_FONT = "Nunito, sans-serif";
// Browsers can't draw taller pictures reliably
const MAX_HEIGHT = 16000;

const splitLongWord = (context, word, maxWidth) => {
  const parts = [];
  let part = '';
  for (const letter of word) {
    if (part && context.measureText(part + letter).width > maxWidth) {
      parts.push(part);
      part = '';
    }
    part += letter;
  }
  return [...parts, part];
};

const wrapText = (context, text, maxWidth) => {
  const words = text.split(/\s+/).flatMap((word) => splitLongWord(context, word, maxWidth));
  const lines = [];
  let line = '';
  for (const word of words) {
    const longer = line ? `${line} ${word}` : word;
    if (line && context.measureText(longer).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  return [...lines, line];
};

// Uses the largest size that fits a square, so short stories fill the picture
const layOutStory = (context, text, availableHeight) => {
  let layout;
  for (let size = 76; size >= 32; size -= 4) {
    context.font = `600 ${size}px ${BODY_FONT}`;
    const lines = wrapText(context, text, WIDTH - MARGIN * 2);
    const lineHeight = Math.round(size * 1.5);
    layout = { size, lines, lineHeight, height: lines.length * lineHeight };
    if (layout.height <= availableHeight) break;
  }
  return layout;
};

export const createStoryImage = async ({ title, text }) => {
  await Promise.all([
    document.fonts.load(`60px ${TITLE_FONT}`),
    document.fonts.load(`600 60px ${BODY_FONT}`),
  ]);

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  context.font = `60px ${TITLE_FONT}`;
  const titleLines = title ? wrapText(context, title, WIDTH - MARGIN * 2) : [];
  const headerHeight = MARGIN + (titleLines.length ? titleLines.length * 74 + 40 : 0);
  const footerHeight = 170;
  const story = layOutStory(context, text, MIN_HEIGHT - headerHeight - footerHeight);
  const height = Math.max(MIN_HEIGHT, headerHeight + story.height + footerHeight);

  if (height > MAX_HEIGHT) {
    throw new Error('This story is too long for a picture. Copy the text instead.');
  }

  // Setting the size clears the canvas and its settings
  canvas.width = WIDTH;
  canvas.height = height;
  context.textBaseline = 'middle';

  const background = context.createLinearGradient(0, 0, WIDTH, height);
  background.addColorStop(0, '#F0FDF9');
  background.addColorStop(0.55, '#D1FAE5');
  background.addColorStop(1, '#EDE9FE');
  context.fillStyle = background;
  context.fillRect(0, 0, WIDTH, height);

  context.fillStyle = '#059669';
  context.font = `60px ${TITLE_FONT}`;
  titleLines.forEach((line, index) => context.fillText(line, MARGIN, MARGIN + 37 + index * 74));

  context.fillStyle = '#134E4A';
  context.font = `600 ${story.size}px ${BODY_FONT}`;
  const spare = height - headerHeight - footerHeight - story.height;
  const storyTop = headerHeight + spare / 2;
  story.lines.forEach((line, index) => {
    context.fillText(line, MARGIN, storyTop + (index + 0.5) * story.lineHeight);
  });

  context.fillStyle = '#4D7C6F';
  context.font = `600 34px ${BODY_FONT}`;
  context.fillText('Written one word at a time', MARGIN, height - 112);
  context.fillStyle = '#7C3AED';
  context.fillText(window.location.host, MARGIN, height - 64);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to make the picture'));
    }, 'image/png');
  });
};
