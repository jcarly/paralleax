import type { Editor, JSONContent } from '@tiptap/core';
import type { TFunction } from 'i18next';

export function createMediaCommands(editor: Editor | null, t: TFunction) {
  return {
    insertImage: () => {
      insertImage(editor, t);
    },
    insertVideo: () => {
      insertVideo(editor, t);
    },
  };
}

function insertImage(editor: Editor | null, t: TFunction) {
  if (!editor) {
    return;
  }
  const url = window.prompt(t('richText.imagePrompt'))?.trim();
  if (url !== undefined && url !== '' && isHttpUrl(url)) {
    editor.chain().focus().setImage({ src: url }).run();
  }
}

function insertVideo(editor: Editor | null, t: TFunction) {
  if (!editor) {
    return;
  }
  const url = window.prompt(t('richText.videoPrompt'))?.trim();
  if (url === undefined || url === '') {
    return;
  }
  const embed = videoEmbed(url, t('richText.youtubeVideo'), t('richText.vimeoVideo'));
  if (embed) {
    editor.chain().focus().insertContent(embed).run();
  }
}

function isHttpUrl(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function videoEmbed(
  url: string,
  youtubeTitle: string,
  vimeoTitle: string,
): JSONContent | undefined {
  const parsed = parseVideoUrl(url);
  if (!parsed) {
    return undefined;
  }
  return (
    youtubeEmbed(parsed, youtubeTitle) ?? vimeoEmbed(parsed, vimeoTitle) ?? directVideo(parsed)
  );
}

function parseVideoUrl(value: string) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

function youtubeEmbed(url: URL, title: string): JSONContent | undefined {
  const videoId =
    url.hostname === 'youtu.be'
      ? url.pathname.slice(1)
      : ['youtube.com', 'www.youtube.com'].includes(url.hostname)
        ? (url.searchParams.get('v') ?? '')
        : '';
  if (!/^[\w-]+$/.test(videoId)) {
    return undefined;
  }
  return {
    type: 'richTextIframe',
    attrs: {
      src: `https://www.youtube-nocookie.com/embed/${videoId}`,
      title,
      allow: 'accelerometer; autoplay; encrypted-media; picture-in-picture',
      allowfullscreen: true,
    },
  };
}

function vimeoEmbed(url: URL, title: string): JSONContent | undefined {
  if (!['vimeo.com', 'www.vimeo.com'].includes(url.hostname)) {
    return undefined;
  }
  const videoId = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (!/^\d+$/.test(videoId)) {
    return undefined;
  }
  return {
    type: 'richTextIframe',
    attrs: { src: `https://player.vimeo.com/video/${videoId}`, title },
  };
}

function directVideo(url: URL): JSONContent {
  return { type: 'richTextVideo', attrs: { src: url.toString() } };
}
