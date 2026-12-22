import { Text, View } from "nsh";
import { Card, GAP, SectionHeader } from "../ui";

export interface SectionCardProps {
  title: string;
  description?: string;
}

export function SectionCard(props: SectionCardProps) {
  return (
    <Card padded>
      <View class={GAP.compact}>
        <SectionHeader title={props.title} />
        {props.description ? <Text class="text-[13px] text-muted-foreground">{props.description}</Text> : null}
      </View>
    </Card>
  );
}
