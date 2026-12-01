import type { CampusDistanceRange, PropertyLocation } from '../types/property'

export function getNearbyCampusNames(location: PropertyLocation): string[] {
  if (location.nearbyCampuses?.length) {
    return location.nearbyCampuses.map((item) => item.campus)
  }
  return location.nearbyCampus ? [location.nearbyCampus] : []
}

export function getCampusDistanceRange(location: PropertyLocation, campus: string): CampusDistanceRange | undefined {
  return location.nearbyCampuses?.find((item) => item.campus === campus)
}

export function formatCampusDistanceRange(range: CampusDistanceRange): string {
  if (range.maxKm === null) return `${range.minKm}+ km`
  if (range.minKm === 0) return `Within ${range.maxKm} km`
  return `${range.minKm}–${range.maxKm} km`
}

export function formatNearbyCampusDistances(location: PropertyLocation): string {
  if (location.nearbyCampuses?.length) {
    return location.nearbyCampuses
      .map((item) => `${item.campus}: ${formatCampusDistanceRange(item)}`)
      .join('; ')
  }
  return location.distanceFromCampus?.replaceAll('_', ' ') || 'Not specified'
}
