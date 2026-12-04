"use client"

import * as React from "react"
import { useState, useRef, useEffect } from "react"
import { cn } from "@/lib/utils"

interface Tab {
  id: string
  label: string
}

interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  tabs: Tab[]
  activeTab?: string
  onTabChange?: (tabId: string) => void
  variant?: "auto" | "light" | "dark"
}

const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  ({ className, tabs, activeTab, onTabChange, variant = "auto", ...props }, ref) => {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
    const [activeIndex, setActiveIndex] = useState(() => {
      if (activeTab === undefined) return 0
      const idx = tabs.findIndex((t) => t.id === activeTab)
      return idx !== -1 ? idx : 0
    })
    const [hoverStyle, setHoverStyle] = useState({})
    const [activeStyle, setActiveStyle] = useState({ left: "0px", width: "0px" })
    const tabRefs = useRef<(HTMLDivElement | null)[]>([])

    useEffect(() => {
      if (activeTab === undefined) return
      const idx = tabs.findIndex((t) => t.id === activeTab)
      if (idx !== -1 && idx !== activeIndex) {
        setActiveIndex(idx)
      }
    }, [activeTab, tabs, activeIndex])

    useEffect(() => {
      if (hoveredIndex !== null) {
        const hoveredElement = tabRefs.current[hoveredIndex]
        if (hoveredElement) {
          const { offsetLeft, offsetWidth } = hoveredElement
          setHoverStyle({
            left: `${offsetLeft}px`,
            width: `${offsetWidth}px`,
          })
        }
      }
    }, [hoveredIndex])

    useEffect(() => {
      const activeElement = tabRefs.current[activeIndex]
      if (activeElement) {
        const { offsetLeft, offsetWidth } = activeElement
        setActiveStyle({
          left: `${offsetLeft}px`,
          width: `${offsetWidth}px`,
        })
      }
    }, [activeIndex, tabs])

    useEffect(() => {
      requestAnimationFrame(() => {
        const initialElement = tabRefs.current[activeIndex] ?? tabRefs.current[0]
        if (initialElement) {
          const { offsetLeft, offsetWidth } = initialElement
          setActiveStyle({
            left: `${offsetLeft}px`,
            width: `${offsetWidth}px`,
          })
        }
      })
    }, [])

    return (
      <div
        ref={ref}
        className={cn("relative", className)}
        {...props}
      >
        <div className="relative">
          {/* Hover Highlight */}
          <div
            className={cn(
              "absolute h-[30px] transition-all duration-300 ease-out rounded-[6px] flex items-center pointer-events-none",
              variant === "light"
                ? "bg-[#0e0f1114]"
                : variant === "dark"
                  ? "bg-[#ffffff1a]"
                  : "bg-[#0e0f1114] dark:bg-[#ffffff1a]"
            )}
            style={{
              ...hoverStyle,
              opacity: hoveredIndex !== null ? 1 : 0,
            }}
          />

          {/* Active Indicator */}
          <div
            className={cn(
              "absolute bottom-[-6px] h-[2px] transition-all duration-300 ease-out pointer-events-none",
              variant === "light"
                ? "bg-[#0e0f11]"
                : variant === "dark"
                  ? "bg-white"
                  : "bg-[#0e0f11] dark:bg-white"
            )}
            style={activeStyle}
          />

          {/* Tabs */}
          <div className="relative flex space-x-[6px] items-center">
            {tabs.map((tab, index) => (
              <div
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el
                }}
                className={cn(
                  "px-3 py-2 cursor-pointer transition-colors duration-300 h-[30px]",
                  index === activeIndex
                    ? variant === "light"
                      ? "text-[#0e0e10]"
                      : variant === "dark"
                        ? "text-white"
                        : "text-[#0e0e10] dark:text-white"
                    : variant === "light"
                      ? "text-[#0e0f1199]"
                      : variant === "dark"
                        ? "text-[#ffffff99]"
                        : "text-[#0e0f1199] dark:text-[#ffffff99]"
                )}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                onClick={() => {
                  setActiveIndex(index)
                  onTabChange?.(tab.id)
                }}
              >
                <div className="text-sm font-medium leading-5 whitespace-nowrap flex items-center justify-center h-full">
                  {tab.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }
)
Tabs.displayName = "Tabs"

export { Tabs }
