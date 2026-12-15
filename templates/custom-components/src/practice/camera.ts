// The practice robot's camera: a moving drawing in place of a video stream. A real camera
// gives a URL such as http://10.2.54.2:1181/?action=stream.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240">
  <rect width="320" height="240" fill="#4a5560"/>
  <path d="M0 240 L110 120 H210 L320 240 Z" fill="#77828c"/>
  <g>
    <rect x="130" y="60" width="60" height="60" fill="white"/>
    <path d="M138 68 h44 v44 h-44 z M149 79 v11 h11 v-11 z M160 90 v11 h11 v-11 z" fill="black" fill-rule="evenodd"/>
    <animateTransform attributeName="transform" type="translate" values="-70 0; 70 0; -70 0" dur="8s" repeatCount="indefinite"/>
  </g>
</svg>`;

export const CAMERA_PICTURE = `data:image/svg+xml,${encodeURIComponent(svg)}`;
