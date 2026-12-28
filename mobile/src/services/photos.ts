import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { apiClient } from './api';

// ancho máximo de las fotos que se suben: menos peso, respuestas más rápidas de la IA.
const MAX_WIDTH = 1024;

export type PhotoSource = 'camera' | 'library';

export type PickPhotoResult =
  | { uri: string }
  | { error: string }
  // el usuario cerró la cámara/galería sin elegir nada.
  | null;

// pide permiso, abre la cámara o la galería y devuelve la foto ya achicada.
export async function pickPhoto(source: PhotoSource): Promise<PickPhotoResult> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    return {
      error:
        source === 'camera'
          ? 'Necesitamos permiso para usar la cámara.'
          : 'Necesitamos permiso para acceder a tus fotos.',
    };
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.7,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return { uri: await preparePhoto(result.assets[0]) };
}

// deja la foto lista para subir (también la usa la cámara propia de la app): la achica a
// MAX_WIDTH si hace falta y siempre la vuelve a guardar, porque así pierde los datos
// escondidos que traen las fotos de la galería, como el lugar donde se sacaron.
export async function preparePhoto(photo: {
  uri: string;
  width?: number;
}): Promise<string> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (photo.width && photo.width > MAX_WIDTH) {
    context.resize({ width: MAX_WIDTH });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
  });
  return saved.uri;
}

// sube una foto al backend. En Expo SDK 57 hay que usar File de expo-file-system
// (el clásico { uri, name, type } tira "Unsupported FormDataPart implementation").
// fields: campos de texto que viajan junto con la foto (ej: latitude y longitude).
export function uploadPhoto<T>(
  endpoint: string,
  uri: string,
  fields: Record<string, string> = {},
): Promise<T> {
  const formData = new FormData();
  formData.append('image', new File(uri), 'foto.jpg');
  for (const [key, value] of Object.entries(fields)) {
    formData.append(key, value);
  }

  return apiClient<T>(endpoint, { method: 'POST', body: formData });
}
