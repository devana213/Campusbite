"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  MapPin,
  Satellite,
  Map as MapIcon,
  LocateFixed,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  Bike,
  Store,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { AMRITA_CAMPUS_CENTER } from "@/lib/constants";
import { haversineMeters } from "@/lib/utils";
import { CampusPlace, PlaceCategory, Seller } from "@/types/database";

const CATEGORY_LABELS: Record<PlaceCategory | "all", string> = {
  all: "All Locations",
  canteen: "Canteens",
  hostel: "Hostels",
  academic: "Academic Buildings",
  shop: "Shops",
  festival_stall: "Festival Stalls",
  pickup_point: "Pickup Points",
};

export function CampusMapClient() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId");
  const { subscribeRealtime, toast } = useApp();

  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [activeSellers, setActiveSellers] = useState<Seller[]>([]);
  const [googleMapsConfigured, setGoogleMapsConfigured] = useState(false);
  const [mapType, setMapType] = useState<"satellite" | "roadmap">("satellite");
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | "all">(
    "all"
  );
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);
  const [originPlaceId, setOriginPlaceId] = useState<string>("");
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [liveTracking, setLiveTracking] = useState<{
    trackingActive: boolean;
    partnerName?: string;
    location?: { latitude: number; longitude: number; updated_at: string };
    pickupPlace?: CampusPlace;
    dropPlace?: CampusPlace;
  } | null>(null);
  const [routeSummary, setRouteSummary] = useState<string>("");

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const directionsRendererRef = useRef<google.maps.DirectionsRenderer | null>(
    null
  );

  const loadMapData = useCallback(async () => {
    const res = await fetch("/api/map", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setPlaces(data.places || []);
      setActiveSellers(data.activeSellers || []);
      setGoogleMapsConfigured(Boolean(data.googleMapsConfigured));
      const canteen = (data.places || []).find(
        (p: CampusPlace) => p.category === "canteen"
      );
      if (canteen && !originPlaceId) setOriginPlaceId(canteen.id);
      if ((data.places || []).length > 0 && !selectedPlace) {
        setSelectedPlace(data.places[1] || data.places[0]);
      }
    }
  }, [originPlaceId, selectedPlace]);

  const loadTracking = useCallback(async () => {
    if (!orderId) return;
    const res = await fetch(`/api/delivery?orderId=${orderId}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setLiveTracking(data);
    }
  }, [orderId]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadMapData();
      void loadTracking();
    });
  }, [loadMapData, loadTracking]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (["delivery_locations", "delivery_requests"].includes(ev.channel)) {
        loadTracking();
      }
      if (ev.channel === "sellers") {
        loadMapData();
      }
    });
  }, [subscribeRealtime, loadTracking, loadMapData]);

  // Initialize Google Maps JS API ONLY when API key is configured
  useEffect(() => {
    if (!googleMapsConfigured || !mapContainerRef.current) return;
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return;

    let cancelled = false;
    const initMap = async () => {
      if (!window.google?.maps) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Google Maps load failed"));
          document.head.appendChild(script);
        });
      }
      if (cancelled || !mapContainerRef.current) return;

      const map = new window.google.maps.Map(mapContainerRef.current, {
        center: {
          lat: AMRITA_CAMPUS_CENTER.lat,
          lng: AMRITA_CAMPUS_CENTER.lng,
        },
        zoom: AMRITA_CAMPUS_CENTER.defaultZoom,
        mapTypeId: mapType === "satellite" ? "satellite" : "roadmap",
        streetViewControl: false,
      });

      googleMapRef.current = map;
      directionsRendererRef.current =
        new window.google.maps.DirectionsRenderer({ map });
    };

    initMap().catch(() => {
      toast.error("Could not load Google Maps script");
    });

    return () => {
      cancelled = true;
    };
  }, [googleMapsConfigured, mapType, toast]);

  // Sync markers on Google Map when filtered places or live tracking change
  useEffect(() => {
    const map = googleMapRef.current;
    if (!map || !window.google?.maps) return;

    map.setMapTypeId(mapType === "satellite" ? "satellite" : "roadmap");
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    const filtered =
      categoryFilter === "all"
        ? places
        : places.filter((p) => p.category === categoryFilter);

    filtered.forEach((place) => {
      const marker = new window.google.maps.Marker({
        position: { lat: place.latitude, lng: place.longitude },
        map,
        title: `${place.name} (${place.verified ? "Verified" : "Demo Location"})`,
      });
      marker.addListener("click", () => setSelectedPlace(place));
      markersRef.current.push(marker);
    });

    if (liveTracking?.trackingActive && liveTracking.location) {
      const riderMarker = new window.google.maps.Marker({
        position: {
          lat: liveTracking.location.latitude,
          lng: liveTracking.location.longitude,
        },
        map,
        title: `Live Partner: ${liveTracking.partnerName}`,
        label: "R",
      });
      markersRef.current.push(riderMarker);
    }
  }, [places, categoryFilter, mapType, liveTracking]);

  const handleLocateMe = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Browser geolocation is not supported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserCoords(coords);
        if (googleMapRef.current) {
          googleMapRef.current.panTo(coords);
        }
        toast.success("Campus geolocation updated!");
      },
      () => {
        toast.error("Location permission denied by browser");
      }
    );
  };

  const handleGetDirections = () => {
    const origin = places.find((p) => p.id === originPlaceId);
    if (!origin || !selectedPlace) return;

    const meters = haversineMeters(
      origin.latitude,
      origin.longitude,
      selectedPlace.latitude,
      selectedPlace.longitude
    );
    const mins = Math.max(2, Math.round(meters / 75));

    if (
      googleMapsConfigured &&
      window.google?.maps &&
      directionsRendererRef.current
    ) {
      const ds = new window.google.maps.DirectionsService();
      ds.route(
        {
          origin: { lat: origin.latitude, lng: origin.longitude },
          destination: {
            lat: selectedPlace.latitude,
            lng: selectedPlace.longitude,
          },
          travelMode: window.google.maps.TravelMode.WALKING,
        },
        (result, status) => {
          if (status === "OK" && result) {
            directionsRendererRef.current?.setDirections(result);
            const leg = result.routes[0]?.legs[0];
            setRouteSummary(
              `Google Walking Route: ${leg?.distance?.text || `${meters}m`} • ${
                leg?.duration?.text || `${mins} min`
              }`
            );
          } else {
            setRouteSummary(
              `Estimated Straight-Line Distance: ${meters}m (~${mins} min walk). Note: Google Walking Directions unavailable for unmapped internal footpaths.`
            );
          }
        }
      );
    } else {
      setRouteSummary(
        `Demo Route Estimate: ${origin.name} → ${selectedPlace.name} • ~${meters}m (~${mins} min walk)`
      );
    }
  };

  const filteredPlaces =
    categoryFilter === "all"
      ? places
      : places.filter((p) => p.category === categoryFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Campus Satellite Map — Ettimadai
          </h1>
          <p className="text-xs text-slate-500">
            Amrita Vishwa Vidyapeetham, Coimbatore • Filter canteens, hostels,
            blocks, stalls &amp; live deliveries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={mapType === "satellite" ? "primary" : "outline"}
            onClick={() => setMapType("satellite")}
          >
            <Satellite className="h-3.5 w-3.5" />
            Satellite
          </Button>
          <Button
            size="sm"
            variant={mapType === "roadmap" ? "primary" : "outline"}
            onClick={() => setMapType("roadmap")}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Road Map
          </Button>
          <Button size="sm" variant="outline" onClick={handleLocateMe}>
            <LocateFixed className="h-3.5 w-3.5 text-[#FF6B00]" />
            Locate Me
          </Button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(Object.keys(CATEGORY_LABELS) as Array<PlaceCategory | "all">).map(
          (cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                categoryFilter === cat
                  ? "bg-[#FF6B00] text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          )
        )}
      </div>

      {/* Live Delivery Banner if tracking an order */}
      {liveTracking && (
        <Card className="border-blue-300 bg-blue-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-900">
              <Bike className="h-5 w-5 text-blue-600" />
              {liveTracking.trackingActive
                ? `Live Tracking: ${liveTracking.partnerName} heading to ${liveTracking.dropPlace?.name}`
                : "Order tracking inactive (waiting for pickup or already completed)"}
            </div>
            {liveTracking.trackingActive && liveTracking.location && (
              <Badge variant="blue">
                GPS: {liveTracking.location.latitude.toFixed(5)},{" "}
                {liveTracking.location.longitude.toFixed(5)}
              </Badge>
            )}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Map Canvas */}
        <div className="lg:col-span-8">
          <Card className="overflow-hidden">
            {googleMapsConfigured ? (
              <div ref={mapContainerRef} className="h-[460px] w-full" />
            ) : (
              /* Honest Demo Fallback when Google Maps API Key is not configured */
              <div className="flex h-[460px] flex-col justify-between bg-slate-900 p-6 text-white">
                <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 text-xs text-amber-100">
                  <div className="flex items-center gap-2 font-bold text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Google Maps JavaScript API Key Not Configured — Demo
                    Coordinate Fallback
                  </div>
                  <p className="mt-1 text-amber-100/90">
                    Real Google Satellite imagery of Amrita Vishwa Vidyapeetham,
                    Ettimadai is integrated via{" "}
                    <code className="font-mono">
                      NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
                    </code>
                    . Add a valid key in{" "}
                    <code className="font-mono">.env.local</code> to load live
                    satellite tiles and Google Walking Directions.
                  </p>
                </div>

                {/* Interactive Campus Coordinate Selector Grid (clearly labelled Demo) */}
                <div className="my-4 grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto sm:grid-cols-3">
                  {filteredPlaces.map((place) => (
                    <button
                      key={place.id}
                      onClick={() => setSelectedPlace(place)}
                      className={`flex flex-col justify-between rounded-xl border p-3 text-left transition cursor-pointer ${
                        selectedPlace?.id === place.id
                          ? "border-[#FF6B00] bg-orange-500/20"
                          : "border-slate-700 bg-slate-800/80 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-xs font-bold text-white">
                          {place.name}
                        </span>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF6B00]" />
                      </div>
                      <div className="mt-2 space-y-1">
                        <div className="font-mono text-[10px] text-slate-300">
                          {place.latitude.toFixed(4)}° N,{" "}
                          {place.longitude.toFixed(4)}° E
                        </div>
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            place.verified
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {place.verified ? "Verified" : "Demo Location"}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <span>
                    Map Center: {AMRITA_CAMPUS_CENTER.lat}° N,{" "}
                    {AMRITA_CAMPUS_CENTER.lng}° E • Mode:{" "}
                    <strong className="text-white uppercase">{mapType}</strong>
                  </span>
                  {userCoords && (
                    <span className="text-emerald-400">
                      Your GPS: {userCoords.lat.toFixed(4)},{" "}
                      {userCoords.lng.toFixed(4)}
                    </span>
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* Route / Directions Calculator */}
          <Card className="mt-4 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Navigation className="h-4 w-4 text-[#FF6B00]" />
              Campus Walking Route &amp; Distance
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={originPlaceId}
                onChange={(e) => setOriginPlaceId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    From: {p.name}
                  </option>
                ))}
              </select>
              <span className="text-xs font-semibold text-slate-500">→</span>
              <span className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-slate-900">
                To: {selectedPlace?.name || "Select a destination"}
              </span>
              <Button size="sm" onClick={handleGetDirections}>
                Get Directions
              </Button>
            </div>
            {routeSummary && (
              <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                {routeSummary}
              </p>
            )}
          </Card>
        </div>

        {/* Right: Selected Location Details + Active Sellers on Map */}
        <div className="space-y-4 lg:col-span-4">
          {selectedPlace && (
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <Badge
                  variant={selectedPlace.verified ? "green" : "amber"}
                >
                  {selectedPlace.verified ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Admin Verified
                    </>
                  ) : (
                    "Demo Location (Unverified)"
                  )}
                </Badge>
                <Badge variant="default">
                  {selectedPlace.category.replace("_", " ")}
                </Badge>
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-slate-900">
                {selectedPlace.name}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {selectedPlace.description}
              </p>
              <div className="mt-3 rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700">
                Lat: {selectedPlace.latitude.toFixed(6)} | Lng:{" "}
                {selectedPlace.longitude.toFixed(6)}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Store className="h-4 w-4 text-emerald-600" />
              Active Campus Sellers on Map
            </h3>
            <div className="mt-3 space-y-2">
              {activeSellers.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{s.shop_name}</span>
                    <Badge variant="green">{s.seller_type}</Badge>
                  </div>
                  <div className="mt-1 text-slate-500">
                    {s.campus_place_name} • {s.operating_hours}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
