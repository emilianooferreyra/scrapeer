/**
 * Albums offered on Inicio before anything is resolved: well-known MusicBrainz releases that
 * have front cover art. Tapping one resolves it like a pasted link.
 */
export type Suggestion = { id: string; title: string; artist: string };

export const coverOf = (releaseId: string) =>
  `https://coverartarchive.org/release/${releaseId}/front-250`;

export const releaseUrl = (releaseId: string) => `https://musicbrainz.org/release/${releaseId}`;

export const SHELVES: { title: string; note: string; albums: Suggestion[] }[] = [
  {
    title: 'Para empezar',
    note: 'tocá una portada y se resuelve',
    albums: [
  { id: '01aa589c-a7cb-45bd-89a3-c2cb8ddab0a9', title: "The Dark Side of the Moon", artist: "Pink Floyd" },
  { id: '1a33443c-3fff-450f-8298-efbc65659d32', title: "In Rainbows", artist: "Radiohead" },
  { id: '098060d4-ba3c-469d-88b0-08642261c7ab', title: "Discovery", artist: "Daft Punk" },
  { id: '04944dc2-3736-45bc-b3b6-63fd42b86136', title: "To Pimp a Butterfly", artist: "Kendrick Lamar" },
  { id: 'aded3f90-b758-451a-aad7-711d5985b05f', title: "Un verano sin ti", artist: "Bad Bunny" },
  { id: '02ac7ce7-4f21-4010-8210-e682085c58ab', title: "Rumours", artist: "Fleetwood Mac" },
  { id: '0117bc63-1c12-403a-904d-66113a70b8dc', title: "MOTOMAMI +", artist: "ROSALÍA" },
  { id: '08f54f68-7c89-4e22-8a0f-ac2b06e48568', title: "Blond", artist: "Frank Ocean" },
    ],
  },
  {
    title: 'Rock nacional',
    note: 'sugerencias',
    albums: [
  { id: '38db376e-d8a5-451f-943e-8d75a85bbcf5', title: "Clics modernos", artist: "Charly García" },
  { id: '1adaff72-dd03-4300-8024-05e3f5b43e66', title: "Canción animal", artist: "Soda Stereo" },
  { id: '049d254c-5ead-4099-888f-ae02f11b6c8a', title: "Artaud", artist: "Pescado Rabioso" },
  { id: '8a36348d-c96b-46c3-adc6-faf765597a07', title: "Bocanada", artist: "Gustavo Cerati" },
    ],
  },
];
