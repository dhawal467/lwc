"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { formatINR } from "@/lib/utils";

interface ReceivablesDatum {
  name: string;
  outstanding: number;
}

export function FinanceReceivablesChart({ data }: { data: ReceivablesDatum[] }) {
  return (
    <div className="h-[230px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
          <XAxis
            dataKey="name"
            stroke="#71717A"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#71717A"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => `₹${value}`}
          />
          <Tooltip
            formatter={(value) => [
              formatINR(typeof value === "number" || typeof value === "string" ? value : 0),
              "Outstanding",
            ]}
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            contentStyle={{
              backgroundColor: "#141418",
              borderColor: "#232329",
              borderRadius: "12px",
              color: "#FAFAFA",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="outstanding" className="fill-primary" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
