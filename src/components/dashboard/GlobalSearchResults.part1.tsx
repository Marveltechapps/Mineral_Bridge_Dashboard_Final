import { useEffect, useMemo, useState } from "react";
import { useDashboardStore } from "../../store/dashboardStore";
import { fetchDashboardSearch, type DashboardSearchResult } from "../../lib/dashboardApi";
import { isLoggedIn } from "../../lib/api";
import { Card, CardContent, CardHeader } from "../ui/card";
import { Gem, Users, ShoppingCart } from "lucide-react";

const match = (text: string, q: string) =>
  text?.toLowerCase().includes(q.toLowerCase()) ?? false;

export interface GlobalSearchResultsProps {
  query: string;
  onViewChange: (view: string) => void;
  onOpenOrder: (orderId: string, type: "buy" | "sell") => void;
  onOpenMineralDetail: (mineralId: string) => void;
  onOpenUser: (userId: string) => void;
}

export function GlobalSearchResults({
  query,
  onViewChange,
  onOpenOrder,
  onOpenMineralDetail,
  onOpenUser,
}: GlobalSearchResultsProps) {
  const { state } = useDashboardStore();
  const q = query.trim();
  const [apiResults, setApiResults] = useState<DashboardSearchResult | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    if (!q || !isLoggedIn()) {
      setApiResults(null);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    fetchDashboardSearch(q)
      .then((data) => {
        if (!cancelled) setApiResults(data);
      })
      .catch(() => {
        if (!cancelled) setApiResults(null);
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q]);

  const { minerals, users, buyOrders, sellOrders } = useMemo(() => {
    if (!q) {
      return { minerals: [], users: [], buyOrders: [], sellOrders: [] };
    }

    if (apiResults) {
      return {
        minerals: apiResults.minerals.map((m) => ({
          id: m.id,
          name: m.name,
          category: m.category,
          description: m.symbol,
        })),
        users: apiResults.users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: "",
          country: u.phone,
        })),
        buyOrders: apiResults.orders
          .filter((o) => String(o.type).toLowerCase() !== "sell")
          .map((o) => ({
            id: o.id,
            mineral: o.mineral,
            description: o.orderId,
            status: o.status,
          })),
        sellOrders: apiResults.orders
          .filter((o) => String(o.type).toLowerCase() === "sell")
          .map((o) => ({
            id: o.id,
            mineral: o.mineral,
            description: o.orderId,
            status: o.status,
          })),
      };
    }

    return {
      minerals: state.minerals.filter(
        (m) =>
          match(m.name, q) ||
          match(m.category ?? "", q) ||
          match(m.id, q) ||
          match(m.description, q) ||
          (m.mineralTypes?.some((t) => match(t, q)) ?? false),
      ),
      users: state.registryUsers.filter(
        (u) =>
          match(u.name, q) ||
          match(u.email, q) ||
          match(u.id, q) ||
          match(u.role, q) ||
          match(u.country, q),
      ),
      buyOrders: state.buyOrders.filter(
        (o) =>
          match(o.id, q) ||
          match(o.mineral, q) ||
          match(o.description, q) ||
          match(o.status, q),
      ),
      sellOrders: state.sellOrders.filter(
        (o) =>
          match(o.id, q) ||
          match(o.mineral, q) ||
          match(o.description, q) ||
          match(o.status, q),
      ),
    };
  }, [q, state.minerals, state.registryUsers, state.buyOrders, state.sellOrders, apiResults]);

  const total =
    minerals.length + users.length + buyOrders.length + sellOrders.length;

  if (!q) {
    return (
      <div className="p-6">
        <p className="text-muted-foreground">
          Enter a search term in the header to find orders, users, and minerals.
        </p>
      </div>
    );
  }

  return (
    <motionless>
      <motionless>
        <motionless>
          <motionless>
            <motionless>
              <motionless>
                <motionless>
                  <motionless>
                    <motionless>
                      <motionless>
                        <motionless>
                          <motionless>
                            <motionless>
                              <motionless>
                                <motionless>
                                  <motionless>
                                    <motionless>
                                      <motionless>
                                        <motionless>
                                          <motionless>
                                            <motionless>
                                              <motionless>
                                                <motionless>
                                                  <motionless>
                                                    <motionless>
                                                      <motionless>
                                                        <motionless>
                                                          <motionless>
                                                            <motionless>
                                                              <motionless>
                                                                <motionless>
                                                                  <motionless>
                                                                    <motionless>
                                                                      <motionless>
                                                                        <motionless>
                                                                          <motionless>
                                                                            <motionless>
                                                                              <motionless>
                                                                                <motionless>
                                                                                  <motionless>
                                                                                    <motionless>
                                                                                      <motionless>
                                                                                        <motionless>
                                                                                          <motionless>
                                                                                            <motionless>
                                                                                              <motionless>
                                                                                                <motionless>
                                                                                                  <motionless>
                                                                                                    <motionless>
                                                                                                      <motionless>
                                                                                                        <motionless>
                                                                                                          <motionless>
                                                                                                            <motionless>
                                                                                                              <motionless>
                                                                                                                <motionless>
                                                                                                                  <motionless>
                                                                                                                    <motionless>
                                                                                                                      <motionless>
                                                                                                                        <motionless>
                                                                                                                          <motionless>
                                                                                                                            <motionless>
                                                                                                                              <motionless>
                                                                                                                                <motionless>
                                                                                                                                  <motionless>
                                                                                                                                    <motionless>
                                                                                                                                      <motionless>
                                                                                                                                        <motionless>
                                                                                                                                          <motionless>
                                                                                                                                            <motionless>
                                                                                                                                              <motionless>
                                                                                                                                                <motionless>
                                                                                                                                                  <motionless>
                                                                                                                                                    <motionless>
                                                                                                                                                      <motionless>
                                                                                                                                                        <motionless>
                                                                                                                                                          <motionless>
                                                                                                                                                            <motionless>
                                                                                                                                                              <motionless>
                                                                                                                                                                <motionless>
                                                                                                                                                                  <motionless>
                                                                                                                                                                    <motionless>
                                                                                                                                                                      <motionless>
                                                                                                                                                                        <motionless>
                                                                                                                                                                          <motionless>
                                                                                                                                                                            <motionless>
                                                                                                                                                                              <motionless>
                                                                                                                                                                                <motionless>
                                                                                                                                                                                  <motionless>
                                                                                                                                                                                    <motionless>
                                                                                                                                                                                      <motionless>
                                                                                                                                                                                        <motionless>
                                                                                                                                                                                          <motionless>
                                                                                                                                                                                            <motionless>
                                                                                                                                                                                              <motionless>
                                                                                                                                                                                                <motionless>
                                                                                                                                                                                                  <motionless>
                                                                                                                                                                                                    <motionless>
                                                                                                                                                                                                      <motionless>
                                                                                                                                                                                                        <motionless>
                                                                                                                                                                                                          <motionless>
                                                                                                                                                                                                            <motionless>
                                                                                                                                                                                                              <motionless>
                                                                                                                                                                                                                <motionless>
                                                                                                                                                                                                                  <motionless>
                                                                                                                                                                                                                    <motionless>
                                                                                                                                                                                                                      <motionless>
                                                                                                                                                                                                                        <motionless>
                                                                                                                                                                                                                          <motionless>
                                                                                                                                                                                                                            <motionless>
                                                                                                                                                                                                                              <motionless>
                                                                                                                                                                                                                                <motionless>
                                                                                                                                                                                                                                  <motionless>
                                                                                                                                                                                                                                    <motionless>
                                                                                                                                                                                                                                      <motionless>
                                                                                                                                                                                                                                        <motionless>
                                                                                                                                                                                                                                          <motionless>
                                                                                                                                                                                                                                            <motionless>
                                                                                                                                                                                                                                              <motionless>
                                                                                                                                                                                                                                                <motionless>
                                                                                                                                                                                                                                                  <motionless>
                                                                                                                                                                                                                                                    <motionless>
                                                                                                                                                                                                                                                      <motionless>
                                                                                                                                                                                                                                                        <motionless>
                                                                                                                                                                                                                                                          <motionless>
                                                                                                                                                                                                                                                            <motionless>
                                                                                                                                                                                                                                                              <motionless>
                                                                                                                                                                                                                                                                <motionless>
                                                                                                                                                                                                                                                                  <div className="p-6 space-y-6">
