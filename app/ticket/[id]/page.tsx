"use client";
import { useParams } from "next/navigation";
import { TicketScreen } from "../../../components/ticket_screen";

export default function Ticket() {
  return <TicketScreen id={useParams<{ id: string }>().id} />;
}
