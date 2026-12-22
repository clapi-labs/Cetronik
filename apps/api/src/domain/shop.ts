/**
 * El local, como se le manda al cliente por WhatsApp desde Chats («Ubicación del local»): WhatsApp lo muestra como un
 * mapa con el nombre y la dirección debajo.
 *
 * Las coordenadas son la esquina de la Calle 42 con Carrera 84 (OpenStreetMap), a unos 12 m de la puerta. Si se cambian,
 * sacarlas del pin del local en Google Maps.
 */
export const SHOP_LOCATION = {
  name: "Cetronik Cali",
  address: "Cl. 42 #84-12, Comuna 17, Cali, Valle del Cauca",
  latitude: 3.3823461,
  longitude: -76.5202405,
} as const;

export type Place = { name: string; address: string; latitude: number; longitude: number };
