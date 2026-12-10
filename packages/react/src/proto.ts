// Decodes protobuf-encoded NetworkTables topics. Kept out of the main entry so only
// apps that import it load protobufjs.
export { default as ProtoDecoder } from './nt4/ProtoDecoder.js';
