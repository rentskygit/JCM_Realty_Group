import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function PlaceholderPage({ title }: { title: string }) {
  return <Card className="max-w-xl rounded-lg shadow-none">
    <CardHeader><h1 className="text-3xl">{title}</h1></CardHeader>
    <CardContent><p className="text-muted-foreground">Coming next</p></CardContent>
  </Card>;
}