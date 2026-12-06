import { BackLink, H2, Notice, Screen, Small } from '@/ui/components';
import { S } from '@/ui/theme';

/** Placeholder for the full Privacy Notice, which is published before HealthOps goes live. */
export default function PrivacyNoticeScreen() {
  return (
    <Screen contentStyle={{ paddingTop: S.md }}>
      <BackLink label="Back" />
      <H2>Privacy Notice</H2>
      <Notice>The full notice will be published here before HealthOps goes live. This demo uses only sample data.</Notice>
      <Small>For Turkish users the Turkish text is authoritative; an English version is offered alongside it.</Small>
    </Screen>
  );
}
