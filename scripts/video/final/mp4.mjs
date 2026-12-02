import fs from 'node:fs';

function* boxes(buffer, start, end) {
  for (let offset = start; offset + 8 <= end;) {
    const shortSize = buffer.readUInt32BE(offset);
    const header = shortSize === 1 ? 16 : 8;
    const size = shortSize === 1 ? Number(buffer.readBigUInt64BE(offset + 8)) : shortSize || end - offset;
    if (size < header || offset + size > end) throw new Error(`Invalid MP4 atom at byte ${offset}`);
    yield { type: buffer.toString('ascii', offset + 4, offset + 8), data: offset + header, end: offset + size };
    offset += size;
  }
}

function moovData(file) {
  const handle = fs.openSync(file, 'r');
  try {
    const length = fs.fstatSync(handle).size;
    const header = Buffer.alloc(16);
    for (let offset = 0; offset + 8 <= length;) {
      fs.readSync(handle, header, 0, 16, offset);
      const shortSize = header.readUInt32BE(0);
      const headerSize = shortSize === 1 ? 16 : 8;
      const size = shortSize === 1 ? Number(header.readBigUInt64BE(8)) : shortSize || length - offset;
      if (size < headerSize || offset + size > length) throw new Error(`Invalid MP4 atom in ${file}`);
      if (header.toString('ascii', 4, 8) === 'moov') {
        const data = Buffer.alloc(size - headerSize);
        fs.readSync(handle, data, 0, data.length, offset + headerSize);
        return data;
      }
      offset += size;
    }
    throw new Error(`Missing moov atom in ${file}`);
  } finally {
    fs.closeSync(handle);
  }
}

// Read exact integer track times, including AAC's edit list for encoder priming.
export function inspectMp4(file) {
  const data = moovData(file);
  const all = (parent, name) => [...boxes(data, parent.data, parent.end)].filter(box => box.type === name);
  const find = (parent, name) => {
    const found = all(parent, name)[0];
    if (!found) throw new Error(`Missing ${name} in ${file}`);
    return found;
  };
  const versioned = (box, v0, v1, size64 = false) => data[box.data] === 1
    ? (size64 ? Number(data.readBigUInt64BE(box.data + v1)) : data.readUInt32BE(box.data + v1))
    : data.readUInt32BE(box.data + v0);
  const time = box => ({ scale: versioned(box, 12, 20), ticks: versioned(box, 16, 24, true) });
  const root = { data: 0, end: data.length };
  const movie = time(find(root, 'mvhd'));
  const tracks = all(root, 'trak').map(track => {
    const trackHeader = find(track, 'tkhd');
    const media = find(track, 'mdia');
    const handler = find(media, 'hdlr');
    const type = data.toString('ascii', handler.data + 8, handler.data + 12);
    if (type !== 'vide' && type !== 'soun') return { type };
    const table = find(find(media, 'minf'), 'stbl');
    const stsd = find(table, 'stsd');
    const sampleEntry = [...boxes(data, stsd.data + 8, stsd.end)][0];
    const stts = find(table, 'stts');
    const timing = [];
    for (let offset = stts.data + 8; offset < stts.end; offset += 8) {
      timing.push({ count: data.readUInt32BE(offset), delta: data.readUInt32BE(offset + 4) });
    }
    const elst = all(track, 'edts').flatMap(edts => all(edts, 'elst'))[0];
    const editTicks = elst && data.readUInt32BE(elst.data + 4) === 1 ? versioned(elst, 8, 8, true) : null;
    return {
      type,
      codec: sampleEntry.type,
      ticks: versioned(trackHeader, 20, 28, true),
      media: time(find(media, 'mdhd')),
      editTicks,
      timing,
      count: data.readUInt32BE(find(table, 'stsz').data + 8),
      ...(type === 'vide' ? {
        width: data.readUInt16BE(sampleEntry.data + 24), height: data.readUInt16BE(sampleEntry.data + 26),
      } : {
        channels: data.readUInt16BE(sampleEntry.data + 16), rate: data.readUInt16BE(sampleEntry.data + 24),
      }),
    };
  });
  return { movie, tracks };
}
