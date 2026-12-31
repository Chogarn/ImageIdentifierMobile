import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../config/constants';
import {
  TONES,
  TOXICITY,
  healthSummary,
  type Tone,
} from '../../services/plantStatus';
import type { DetallesAnimal, DetallesPlanta } from '../../types';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// salud según la foto con la que se identificó.
export function PlantHealth({ salud }: { salud: DetallesPlanta['salud'] }) {
  const { tone, icon } = healthSummary(salud, undefined);
  const title = {
    sana: 'Se ve sana',
    posible_problema: `Posible problema: ${salud.problema}`,
    no_determinado: 'No se pudo evaluar con esta foto',
  }[salud.estado];

  return (
    <View style={styles.group}>
      <Notice
        tone={tone}
        icon={icon}
        title={title}
        body={
          salud.estado === 'posible_problema'
            ? `Qué hacer: ${salud.tratamiento}`
            : undefined
        }
      />
      <Text style={styles.disclaimer}>
        Orientativo: se basa solo en la foto con la que la identificaste.
      </Text>
    </View>
  );
}

export function PlantCare({ cuidados }: { cuidados: DetallesPlanta['cuidados'] }) {
  return (
    <View style={styles.group}>
      <InfoRow icon="water-outline" label="Riego" value={cuidados.riego} />
      <InfoRow icon="white-balance-sunny" label="Luz" value={cuidados.luz} />
      <InfoRow
        icon="thermometer"
        label="Temperatura"
        value={cuidados.temperatura}
      />
      <Notice
        tone="neutral"
        icon="lightbulb-on-outline"
        title="Consejo"
        body={cuidados.consejo}
      />
    </View>
  );
}

// toxicidad y origen.
export function PlantAbout({ detalles }: { detalles: DetallesPlanta }) {
  const { toxicidad, origen } = detalles;
  const { tone, icon, title } =
    TOXICITY[toxicidad.esToxica] ?? TOXICITY.desconocido;

  return (
    <View style={styles.group}>
      <Notice tone={tone} icon={icon} title={title} body={toxicidad.detalle} />
      {/* las plantas guardadas antes de agregar este campo no lo tienen. */}
      {!!origen && <InfoRow icon="earth" label="De dónde es" value={origen} />}
    </View>
  );
}

// peligrosidad y hábitat. La app ya no identifica animales, pero los guardados se conservan.
export function AnimalDetails({ detalles }: { detalles: DetallesAnimal }) {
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
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 12,
  },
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
  infoLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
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
