import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../config/constants';
import type { DetallesAnimal, DetallesPlanta, Identification } from '../../types';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// colores de los avisos: bien (verde), atención (ámbar), peligro (rojo), sin datos (gris).
const TONES = {
  ok: { background: '#EAF3DE', text: '#27500A', icon: '#3B6D11' },
  warning: { background: '#FAEEDA', text: '#633806', icon: '#854F0B' },
  danger: { background: '#FCEBEB', text: '#791F1F', icon: '#A32D2D' },
  neutral: { background: '#F1EFE8', text: '#444441', icon: '#5F5E5A' },
} as const;

type Tone = keyof typeof TONES;

// secciones extra de la ficha: salud/origen/cuidados/toxicidad para plantas, hábitat/peligrosidad para animales.
export function IdentificationDetails({ item }: { item: Identification }) {
  if (item.tipo === 'planta' && item.detalles?.planta) {
    return <PlantDetails detalles={item.detalles.planta} />;
  }
  if (item.tipo === 'animal' && item.detalles?.animal) {
    return <AnimalDetails detalles={item.detalles.animal} />;
  }
  return null;
}

function PlantDetails({ detalles }: { detalles: DetallesPlanta }) {
  const { cuidados, salud, toxicidad } = detalles;

  const saludTone: Record<DetallesPlanta['salud']['estado'], Tone> = {
    sana: 'ok',
    posible_problema: 'warning',
    no_determinado: 'neutral',
  };
  const saludTitle = {
    sana: 'Se ve sana',
    posible_problema: `Posible problema: ${salud.problema}`,
    no_determinado: 'No se pudo evaluar con esta foto',
  }[salud.estado];

  const toxTone: Record<DetallesPlanta['toxicidad']['esToxica'], Tone> = {
    si: 'danger',
    no: 'ok',
    desconocido: 'neutral',
  };
  const toxTitle = {
    si: 'Tóxica',
    no: 'No es tóxica',
    desconocido: 'Toxicidad desconocida',
  }[toxicidad.esToxica];

  return (
    <>
      <Section title="Salud">
        <Notice
          tone={saludTone[salud.estado]}
          icon={salud.estado === 'sana' ? 'heart-pulse' : 'stethoscope'}
          title={saludTitle}
          body={
            salud.estado === 'posible_problema'
              ? `Qué hacer: ${salud.tratamiento}`
              : undefined
          }
        />
        <Text style={styles.disclaimer}>
          Orientativo: se basa solo en lo que se ve en la foto.
        </Text>
      </Section>

      {/* las plantas guardadas antes de agregar este campo no lo tienen. */}
      {!!detalles.origen && (
        <Section title="De dónde es">
          <InfoRow icon="earth" label="Origen" value={detalles.origen} />
        </Section>
      )}

      <Section title="Cuidados">
        <View style={styles.careGrid}>
          <CareTile icon="water-outline" label="Riego" value={cuidados.riego} />
          <CareTile
            icon="white-balance-sunny"
            label="Luz"
            value={cuidados.luz}
          />
          <CareTile
            icon="thermometer"
            label="Temperatura"
            value={cuidados.temperatura}
          />
        </View>
        <Notice
          tone="neutral"
          icon="lightbulb-on-outline"
          title="Consejo"
          body={cuidados.consejo}
        />
      </Section>

      <Section title="Toxicidad">
        <Notice
          tone={toxTone[toxicidad.esToxica]}
          icon={
            toxicidad.esToxica === 'si' ? 'alert-outline' : 'check-circle-outline'
          }
          title={toxTitle}
          body={toxicidad.detalle}
        />
      </Section>
    </>
  );
}

function AnimalDetails({ detalles }: { detalles: DetallesAnimal }) {
  const { peligrosidad } = detalles;

  const tone: Record<DetallesAnimal['peligrosidad']['nivel'], Tone> = {
    inofensivo: 'ok',
    precaucion: 'warning',
    peligroso: 'danger',
  };
  const title = {
    inofensivo: 'Inofensivo',
    precaucion: 'Precaución',
    peligroso: 'Peligroso',
  }[peligrosidad.nivel];

  return (
    <>
      <Section title="Peligrosidad">
        <Notice
          tone={tone[peligrosidad.nivel]}
          icon={
            peligrosidad.nivel === 'inofensivo'
              ? 'shield-check-outline'
              : 'alert-outline'
          }
          title={title}
          body={`${peligrosidad.detalle} ${peligrosidad.queHacer}`}
        />
      </Section>

      <Section title="Dónde vive y qué come">
        <InfoRow icon="pine-tree" label="Hábitat" value={detalles.habitat} />
        <InfoRow
          icon="food-apple-outline"
          label="Alimentación"
          value={detalles.alimentacion}
        />
      </Section>
    </>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Notice({
  tone,
  icon,
  title,
  body,
}: {
  tone: Tone;
  icon: IconName;
  title: string;
  body?: string;
}) {
  const colors = TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: colors.background }]}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.icon} />
      <View style={styles.noticeText}>
        <Text style={[styles.noticeTitle, { color: colors.text }]}>{title}</Text>
        {!!body && (
          <Text style={[styles.noticeBody, { color: colors.text }]}>{body}</Text>
        )}
      </View>
    </View>
  );
}

function CareTile({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.careTile}>
      <MaterialCommunityIcons name={icon} size={22} color={COLORS.primary} />
      <Text style={styles.careLabel}>{label}</Text>
      <Text style={styles.careValue}>{value}</Text>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <MaterialCommunityIcons name={icon} size={20} color={COLORS.primary} />
      </View>
      <View style={styles.noticeText}>
        <Text style={styles.careLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionBody: {
    marginTop: 10,
    gap: 10,
  },
  disclaimer: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  notice: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 14,
  },
  noticeText: {
    flex: 1,
    gap: 2,
  },
  noticeTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  noticeBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  careGrid: {
    gap: 10,
  },
  careTile: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 14,
    gap: 2,
  },
  careLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  careValue: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoValue: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
});
