export const INPUT = 1;
const SHORT_INPUT = 3;
const SHORT_DASH = 4;
export function encodeInput(sequence:number,tick:number,x:number,z:number,dash:boolean,compact=false) {
  if (compact) {
    // The simulation only consumes sequence, axes and the dash edge.
    return Uint8Array.of(dash ? SHORT_DASH : SHORT_INPUT,sequence,sequence>>>8,Math.round(x*127),Math.round(z*127)).buffer;
  }
  const data = new DataView(new ArrayBuffer(8));
  data.setUint8(0, INPUT);
  data.setUint16(1, sequence, true);
  data.setUint16(3, tick, true);
  data.setInt8(5, Math.round(x * 127));
  data.setInt8(6, Math.round(z * 127));
  data.setUint8(7, Number(dash));
  return data.buffer;
}
export function readInput(data: Uint8Array) {
  const compact=data.byteLength===5 && (data[0]===SHORT_INPUT || data[0]===SHORT_DASH);
  if (!compact && (data.byteLength !== 8 || data[0] !== INPUT || data[7] > 1)) return;
  const v = new DataView(data.buffer,data.byteOffset,data.byteLength);
  const x = v.getInt8(compact ? 3 : 5) / 127;
  const z = v.getInt8(compact ? 4 : 6) / 127;
  if (Math.abs(x) > 1 || Math.abs(z) > 1) return;
  const length = Math.max(1,Math.hypot(x,z));
  return { seq:v.getUint16(1,true), x:x/length, z:z/length, dash:compact ? data[0]===SHORT_DASH : data[7] === 1 };
}
