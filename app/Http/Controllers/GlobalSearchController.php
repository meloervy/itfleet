<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\Device;
use App\Models\Employee;
use App\Models\PurchaseOrder;
use App\Models\SoftwareLicense;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GlobalSearchController extends Controller
{
    /**
     * Cross-entity instant search for the enterprise command palette.
     */
    public function quick(Request $request): JsonResponse
    {
        $query = trim((string) $request->input('q', ''));
        $canViewFinancials = $request->user()?->role !== UserRole::Technician;

        if (mb_strlen($query) < 1) {
            return response()->json([
                'query' => '',
                'results' => [
                    'devices' => [],
                    'employees' => [],
                    'licenses' => [],
                    'vendors' => [],
                    'purchase_orders' => [],
                ],
            ]);
        }

        $like = "%{$query}%";

        $devices = Device::query()
            ->select(['id', 'asset_tag', 'serial_number', 'brand', 'model', 'device_type', 'status', 'location'])
            ->where(function ($q) use ($like): void {
                $q->where('asset_tag', 'like', $like)
                    ->orWhere('serial_number', 'like', $like)
                    ->orWhere('brand', 'like', $like)
                    ->orWhere('model', 'like', $like)
                    ->orWhere('location', 'like', $like);
            })
            ->orderBy('asset_tag')
            ->limit(6)
            ->get()
            ->map(fn (Device $device): array => [
                'id' => $device->id,
                'title' => "{$device->asset_tag} · {$device->brand} {$device->model}",
                'subtitle' => implode(' · ', array_filter([
                    ucfirst((string) $device->device_type),
                    str_replace('_', ' ', (string) $device->status),
                    $device->location,
                ])),
                'status' => $device->status,
                'href' => route('devices.show', $device->id),
            ])
            ->values();

        $employees = Employee::query()
            ->with('roleProfile:id,name')
            ->select(['id', 'name', 'department', 'role_profile_id'])
            ->where(function ($q) use ($like): void {
                $q->where('name', 'like', $like)
                    ->orWhere('department', 'like', $like);
            })
            ->orderBy('name')
            ->limit(5)
            ->get()
            ->map(fn (Employee $employee): array => [
                'id' => $employee->id,
                'title' => $employee->name,
                'subtitle' => implode(' · ', array_filter([
                    $employee->department,
                    $employee->roleProfile?->name,
                ])),
                'href' => route('employees.index', ['search' => $employee->name]),
            ])
            ->values();

        $licenses = SoftwareLicense::query()
            ->select(['id', 'name', 'vendor', 'category', 'status', 'total_seats'])
            ->where(function ($q) use ($like): void {
                $q->where('name', 'like', $like)
                    ->orWhere('vendor', 'like', $like)
                    ->orWhere('category', 'like', $like);
            })
            ->orderBy('name')
            ->limit(5)
            ->get()
            ->map(fn (SoftwareLicense $license): array => [
                'id' => $license->id,
                'title' => $license->name,
                'subtitle' => "{$license->vendor} · {$license->total_seats} seats · ".ucfirst((string) $license->category),
                'status' => $license->status,
                'href' => route('licenses.index', ['search' => $license->name]),
            ])
            ->values();

        $vendors = Vendor::query()
            ->select(['id', 'name', 'code', 'category', 'status', 'contact_name'])
            ->where(function ($q) use ($like): void {
                $q->where('name', 'like', $like)
                    ->orWhere('code', 'like', $like)
                    ->orWhere('contact_name', 'like', $like);
            })
            ->orderBy('name')
            ->limit(5)
            ->get()
            ->map(fn (Vendor $vendor): array => [
                'id' => $vendor->id,
                'title' => $vendor->name.($vendor->code ? " ({$vendor->code})" : ''),
                'subtitle' => implode(' · ', array_filter([
                    ucfirst((string) $vendor->category),
                    $vendor->contact_name,
                ])),
                'status' => $vendor->status,
                'href' => route('procurement.index', ['tab' => 'vendors', 'search' => $vendor->name]),
            ])
            ->values();

        $purchaseOrders = PurchaseOrder::query()
            ->with('vendor:id,name')
            ->select(['id', 'po_number', 'title', 'vendor_id', 'department', 'status', 'total_amount'])
            ->where(function ($q) use ($like): void {
                $q->where('po_number', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('department', 'like', $like);
            })
            ->orderByDesc('created_at')
            ->limit(5)
            ->get()
            ->map(fn (PurchaseOrder $order): array => [
                'id' => $order->id,
                'title' => "{$order->po_number} · {$order->title}",
                'subtitle' => implode(' · ', array_filter([
                    $order->vendor?->name,
                    $order->department,
                    $canViewFinancials ? '₱'.number_format((float) $order->total_amount, 2) : null,
                ])),
                'status' => $order->status,
                'href' => route('procurement.index', ['tab' => 'orders', 'search' => $order->po_number]),
            ])
            ->values();

        return response()->json([
            'query' => $query,
            'results' => [
                'devices' => $devices,
                'employees' => $employees,
                'licenses' => $licenses,
                'vendors' => $vendors,
                'purchase_orders' => $purchaseOrders,
            ],
        ]);
    }
}
