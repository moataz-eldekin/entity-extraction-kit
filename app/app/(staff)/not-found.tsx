import { NoAnswer } from "@/components/NoAnswer";

export default function NotFound() {
  return <NoAnswer problem={{ title: "Not found", message: "This page or note does not exist. Somebody may have deleted the note." }} gone />;
}
