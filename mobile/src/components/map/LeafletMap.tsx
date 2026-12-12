import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { COLORS } from '../../config/constants';
import type { Identification } from '../../types';

// OpenStreetMap pide que cada app se identifique al pedir mosaicos.
const USER_AGENT = 'ImageIdentifierMobile/1.0 (app personal de aprendizaje)';

// huellas (hash SHA-256) de Leaflet 1.9.4, las mismas que publica leafletjs.com/download.html.
// Si el CDN sirviera un archivo distinto (ej: modificado por un atacante), el WebView no lo
// carga y el mapa queda gris, en vez de correr código ajeno con las ubicaciones del usuario.
// Si se actualiza Leaflet, hay que cambiar la versión de las URLs y estas dos huellas juntas.
const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

export interface MapPinData {
  id: string;
  latitude: number;
  longitude: number;
  tipo: Identification['tipo'];
}

// el mapa es una página web chiquita con Leaflet (librería de mapas) y los mosaicos
// de OpenStreetMap: no hace falta cuenta, clave ni tarjeta (CARTO, en cambio, pide clave).
// Su política de uso pide identificar la app (ver USER_AGENT) y no abusar: para una
// app personal está bien; si algún día se publica con muchos usuarios, cambiar de proveedor.
// (react-native-maps usa el motor de Google, que en Expo Go falla sin una clave propia).
// React Native le manda los pines con injectJavaScript y la página avisa los toques
// con postMessage.
function buildHtml(interactive: boolean) {
  const colors = {
    planta: COLORS.primary,
    animal: COLORS.accent,
    desconocido: '#888780',
  };
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"
  integrity="${LEAFLET_CSS_SRI}" crossorigin="">
<script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"
  integrity="${LEAFLET_JS_SRI}" crossorigin=""></script>
<style>
  html, body, #map { margin: 0; height: 100%; background: ${COLORS.surfaceMuted}; }
  .pin { display: flex; align-items: center; justify-content: center; border-radius: 50%;
         border: 2px solid #fff; box-sizing: border-box; width: 30px; height: 30px; }
  .pin.sel { width: 40px; height: 40px; border: 3px solid #FAC775; }
  .pin svg { width: 55%; height: 55%; fill: #fff; }
  .leaflet-control-attribution { font-size: 10px; }
</style>
</head><body><div id="map"></div>
<script>
  var COLORS = ${JSON.stringify(colors)};
  var LEAF = '<svg viewBox="0 0 24 24"><path d="M17 8C8 10 5.9 16.2 3.8 21.3l1.9.7 1-2.3c.5.2 1 .3 1.3.3C19 20 22 3 22 3c-1 2-8 2.3-13 3.3S2 11.5 2 13.5s1.8 3.8 1.8 3.8C7 8 17 8 17 8z"/></svg>';
  var PAW = '<svg viewBox="0 0 24 24"><circle cx="5" cy="10" r="2.3"/><circle cx="9" cy="5.5" r="2.3"/><circle cx="15" cy="5.5" r="2.3"/><circle cx="19" cy="10" r="2.3"/><path d="M12 11c-3 0-6.5 4.5-6.5 7.2 0 1.7 1.4 2.3 3 2.3 1.4 0 2.3-.8 3.5-.8s2.1.8 3.5.8c1.6 0 3-.6 3-2.3C18.5 15.5 15 11 12 11z"/></svg>';
  var I = ${interactive ? 'true' : 'false'};
  var map = L.map('map', {
    zoomControl: false, dragging: I, touchZoom: I, doubleClickZoom: I,
    scrollWheelZoom: false, boxZoom: false, keyboard: false
  }).setView([-34.6, -58.4], 3);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap'
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);

  function send(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
  function icon(tipo, sel) {
    var size = sel ? 40 : 30;
    return L.divIcon({
      className: '',
      html: '<div class="pin' + (sel ? ' sel' : '') + '" style="background:' + COLORS[tipo] + '">' + (tipo === 'animal' ? PAW : LEAF) + '</div>',
      iconSize: [size, size], iconAnchor: [size / 2, size / 2]
    });
  }
  map.on('click', function () { send({ type: 'map' }); });

  // s: { pins, selectedId, fit, bottomPad }
  window.render = function (s) {
    layer.clearLayers();
    s.pins.forEach(function (p) {
      var sel = p.id === s.selectedId;
      L.marker([p.latitude, p.longitude], { icon: icon(p.tipo, sel), zIndexOffset: sel ? 1000 : 0 })
        .on('click', function () { send({ type: 'pin', id: p.id }); })
        .addTo(layer);
    });
    if (!s.fit || s.pins.length === 0) return;
    if (s.pins.length === 1) {
      map.setView([s.pins[0].latitude, s.pins[0].longitude], 15);
    } else {
      map.fitBounds(s.pins.map(function (p) { return [p.latitude, p.longitude]; }), {
        paddingTopLeft: [50, 60], paddingBottomRight: [50, s.bottomPad], maxZoom: 16
      });
    }
  };
  send({ type: 'ready' });
</script></body></html>`;
}

export function LeafletMap({
  pins,
  selectedId = null,
  interactive = true,
  bottomPadding = 50,
  onPinPress,
  onMapPress,
  style,
}: {
  pins: MapPinData[];
  selectedId?: string | null;
  interactive?: boolean;
  // espacio libre abajo al encuadrar (ej: para la tarjeta que tapa el mapa).
  bottomPadding?: number;
  onPinPress?: (id: string) => void;
  onMapPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const webRef = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const lastFitKey = useRef<string | null>(null);
  const html = useMemo(() => buildHtml(interactive), [interactive]);

  // encuadra solo cuando cambian los pines (otro filtro), no al elegir uno.
  const pinsKey = pins
    .map((p) => `${p.id}:${p.latitude},${p.longitude}`)
    .join('|');

  useEffect(() => {
    if (!ready) return;
    const fit = lastFitKey.current !== pinsKey;
    lastFitKey.current = pinsKey;
    const state = { pins, selectedId, fit, bottomPad: bottomPadding };
    // solo van ids, números y el tipo: nada escrito por el usuario entra al JS de la página.
    webRef.current?.injectJavaScript(
      `window.render(${JSON.stringify(state)}); true;`,
    );
    // pins se recrea en cada render: pinsKey dice si cambió de verdad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pinsKey, selectedId, bottomPadding]);

  const onMessage = (event: WebViewMessageEvent) => {
    let msg: { type?: string; id?: string };
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'ready') setReady(true);
    else if (msg.type === 'pin' && typeof msg.id === 'string')
      onPinPress?.(msg.id);
    else if (msg.type === 'map') onMapPress?.();
  };

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={webRef}
        source={{ html }}
        originWhitelist={['*']}
        userAgent={USER_AGENT}
        onMessage={onMessage}
        scrollEnabled={false}
        // la página no navega a ningún lado (ni siquiera con los links de la atribución).
        onShouldStartLoadWithRequest={(req) => req.url === 'about:blank'}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
  },
  web: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
